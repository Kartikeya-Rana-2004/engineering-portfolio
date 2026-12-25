"""Search for a sequence of faults that makes two systems disagree.

A seed fixes the whole run: which orders change, when the process dies and which messages
arrive twice or late. Any failure can therefore be replayed, then cut down to the fewest
steps that still cause it. Three designs face the same faults:

  dual_write   save the order, then send a message
  at_least_once  save both together, but add up whatever arrives
  ledgerstream the real OutboxSource and Projection from core.py
"""
import json
import random
import sqlite3
import tempfile
from pathlib import Path
from ledgerstream.core import OutboxSource, Projection

STEPS = ("save", "save_crash", "deliver", "deliver_crash", "deliver_again", "deliver_late")
WEIGHTS = (6, 2, 4, 2, 2, 1)
DESIGNS = ("dual_write", "at_least_once", "ledgerstream")


def schedule(seed, length=14):
    """A list of plain steps, so a failing run can be saved, read and replayed."""
    rng = random.Random(seed)
    steps = []
    for _ in range(length):
        kind = rng.choices(STEPS, WEIGHTS)[0]
        steps.append([kind, rng.randint(1, 3), rng.randint(1, 9) * 1000] if kind.startswith("save") else [kind, rng.randint(1, 3), 0])
    return steps


class DualWrite:
    """The order and its message are separate writes, so a crash between them loses the message."""
    def __init__(self):
        self.source, self.queue, self.sink, self.done = {}, [], {}, 0

    def save(self, order, cents, crash):
        self.source[order] = cents
        if not crash:
            self.queue.append((order, cents))

    def deliver(self, count, crash=False, start=None):
        for order, cents in self.queue[self.done if start is None else start:][:count]:
            self.sink[order] = cents
        if start is None and not crash:
            self.done = min(len(self.queue), self.done + count)

    def late(self):
        waiting = self.queue[self.done:self.done + 2]
        for order, cents in reversed(waiting):
            self.sink[order] = cents
        self.done += len(waiting)

    def settle(self):
        self.deliver(len(self.queue))
        return self.source, self.sink


class AtLeastOnce(DualWrite):
    """Nothing is lost, but the report adds each change, so a repeated message counts twice."""
    def save(self, order, cents, crash):
        if crash:
            return
        self.queue.append((order, cents - self.source.get(order, 0)))
        self.source[order] = cents

    def deliver(self, count, crash=False, start=None):
        for order, change in self.queue[self.done if start is None else start:][:count]:
            self.sink[order] = self.sink.get(order, 0) + change
        if start is None and not crash:
            self.done = min(len(self.queue), self.done + count)

    def late(self):
        self.deliver(2)


class Ledger:
    def __init__(self, folder):
        self.source, self.sink = OutboxSource(Path(folder) / "source.sqlite"), Projection(Path(folder) / "sink.sqlite")
        self.stream = self.source.stream

    def save(self, order, cents, crash):
        key = f"order-{order}"
        try:
            self.source.change(key, {"order_id": key, "amount_cents": cents, "status": "paid"}, fail_after_source=crash)
        except RuntimeError:
            pass

    def deliver(self, count, crash=False, start=None):
        events = self.source.read(self.sink.checkpoint(self.stream) if start is None else start, count)
        try:
            self.sink.apply(events, fail_after=len(events) if crash and events else None)
        except RuntimeError:
            pass

    def late(self):
        events = self.source.read(self.sink.checkpoint(self.stream), 2)
        try:
            self.sink.apply(list(reversed(events)))
        except ValueError:
            pass  # A gap is refused and nothing moves. The next delivery sends them in order.

    def settle(self):
        self.deliver(10000)
        def table(path, sql):
            c = sqlite3.connect(path)
            try:
                return {k: json.loads(p)["amount_cents"] for k, p in c.execute(sql)}
            finally:
                c.close()
        return table(self.source.path, "SELECT order_id,payload FROM orders WHERE deleted=0"), table(self.sink.path, "SELECT entity_key,payload FROM state WHERE deleted=0")


def run(design, steps):
    """Play the steps, let the system finish its work, then compare both sides."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        system = {"dual_write": DualWrite, "at_least_once": AtLeastOnce}[design]() if design != "ledgerstream" else Ledger(folder)
        for kind, number, cents in steps:
            if kind in ("save", "save_crash"):
                system.save(number, cents, kind == "save_crash")
            elif kind == "deliver_late":
                system.late()
            else:
                system.deliver(number, crash=kind == "deliver_crash", start=0 if kind == "deliver_again" else None)
        source, sink = system.settle()
        return {"agrees": source == sink, "source": sum(source.values()), "sink": sum(sink.values())}


def shrink(design, steps):
    """Drop steps one at a time for as long as the run still fails."""
    steps, smaller = list(steps), True
    while smaller:
        smaller = False
        for i in range(len(steps)):
            shorter = steps[:i] + steps[i + 1:]
            if not run(design, shorter)["agrees"]:
                steps, smaller = shorter, True
                break
    return steps


def search(design, seeds):
    failing = [seed for seed in seeds if not run(design, schedule(seed))["agrees"]]
    report = {"design": design, "schedules": len(seeds), "disagreed": len(failing)}
    if failing:
        shortest = min((shrink(design, schedule(seed)) for seed in failing[:40]), key=len)
        report.update(first_failing_seed=failing[0], shortest_cause=shortest, result=run(design, shortest))
    return report
