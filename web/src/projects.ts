import { SITES } from "@/ui/kit";
import forecast from "./shots/forecast.webp";
import housing from "./shots/housing.webp";
import sales from "./shots/sales.webp";
import truecost from "./shots/truecost.webp";

/** The five systems that have a page here, in reading order. The reasons come from docs/. */
export const SYSTEMS = [
  { id: "civicflow", name: "CivicFlow", line: "Loads the same file twice without double counting", title: "Load the same file twice and nothing breaks", code: "civicflow/pipeline.py",
    ask: "Why did yesterday’s requests double?",
    answer: "Someone reran a failed load, and every row went in twice. CivicFlow recognizes rows it already has and updates only the ones that changed.",
    problem: "New York’s 311 service logs complaints about things like noise, heating and potholes, and a record can change after it’s created. Load the same file twice and a simple pipeline counts every request twice. Overwrite the old data instead, and one bad file can wipe out good records.",
    who: "An operations team that reports how many requests came in each day and how long they took to close.",
    useful: "Anyone can rerun a failed load without working out what already went in. Corrections replace the old row, and every rejected row keeps the reason it was rejected.",
  },
  { id: "contractwatch", name: "ContractWatch", line: "Stops a broken file before it spreads", title: "Catch a broken file before it spreads", code: "contractwatch/core.py",
    ask: "Who changed the file, and since when?",
    answer: "A supplier renamed a column and nothing crashed, so nobody noticed. ContractWatch checks each file against agreed rules and stops the load when it doesn’t match.",
    problem: "Say a supplier renames a column or starts sending dates in a new format. Nothing crashes. The bad values go into the reports, and by the time someone spots a strange number, it’s hard to trace where it came from.",
    who: "Any team that loads files it doesn’t control, from a partner, a vendor or another department.",
    useful: "The problem shows up when the file arrives, with a list of which rows broke which rule. CivicFlow runs this same check before it changes any data.",
  },
  { id: "ledgerstream", name: "LedgerStream", line: "Keeps two systems matching through a crash", title: "Crash it halfway and the totals still match", code: "ledgerstream/core.py",
    ask: "Why does the report show fewer orders than the shop?",
    answer: "The app crashed after saving an order and before telling the report. LedgerStream saves the order and its message together, so a crash can’t separate them.",
    problem: "A shop saves an order, then tells its reporting system about it. If the app crashes between those two steps, the order exists but the report never hears about it. Sending the message again can be just as bad, because the same sale gets counted twice.",
    who: "Teams that keep a second copy of live data, such as a sales report, a search index or a stock count.",
    useful: "After a crash it carries on from where it stopped, and sending everything again changes nothing. The two totals match without anyone comparing them by hand.",
  },
  { id: "awsflow", name: "AWSFlow", line: "Hides a batch until it’s finished", title: "Readers never see a half-written batch", code: "awsflow/worker.py",
    ask: "Why is today’s total so low?",
    answer: "The report ran while the data was still being written. AWSFlow marks a batch as finished only at the very end, and its queries skip any batch without that mark.",
    problem: "A cloud job often writes one day of data as many files. If it stops halfway, some files are there, some aren’t, and nothing says so. A report that runs at that moment shows a total that’s too low but looks normal.",
    who: "Teams that keep data in cloud storage such as Amazon S3 and run reports straight from it.",
    useful: "Reports that use its queries skip unfinished batches, so a partial total never looks like a real one. Failed batches are retried, and one that keeps failing is set aside for a person to look at instead of blocking the rest.",
  },
  { id: "demandserve", name: "DemandServe", line: "Tests a forecast against “same as yesterday”", title: "A forecast that has to beat “same as yesterday”", code: "demandserve/model.py",
    ask: "Is the forecast any better than guessing?",
    answer: "You can’t tell until you compare them. DemandServe tests its model on later dates it never saw, next to simple guesses like “same as yesterday”.",
    problem: "A forecast can look accurate because it was tested on days it had already seen, or because nobody compared it with a simple guess. The team then plans around a model that adds nothing.",
    who: "Anyone who plans tomorrow from past counts, such as a bike rental company deciding how many bikes to put out.",
    useful: "It gives a fair answer before anyone depends on the model. It also refuses to predict dates more than a year past its training data, when its answers would no longer mean much.",
  },
] as const;
export type SystemId = (typeof SYSTEMS)[number]["id"];
export type System = (typeof SYSTEMS)[number];
export const system = (id: string) => SYSTEMS.find((s) => s.id === id);

/** Projects with a site of their own. */
export const LIVE = [
  { href: SITES.truecost, img: truecost, name: "TrueCost", problem: "An AI agent can call a model several times before it finishes, so you only learn the cost at the end.", line: "TrueCost sets a token budget before the agent starts. In the final test, 95% of 1,800 runs stayed inside it. It’s my Penn State capstone, and I led the project." },
  { href: SITES.housing, img: housing, name: "California house prices", problem: "Home values depend heavily on location, so a state average tells you little about any one area.", line: "Click the map to get a 1990 value with a likely range, then change things like income or home age to see how the estimate moves." },
  { href: SITES.sales, img: sales, name: "AdventureWorks sales", problem: "Orders, customers and products arrive as separate files, so a simple question like “what sells best?” takes real work.", line: "This joins two and a half years of sample sales into one dashboard. The Azure, PySpark and dbt code for a full pipeline is included." },
  { href: SITES.forecast, img: forecast, name: "Forecasting a random walk", problem: "It’s easy to make a price forecast look good, and expensive to trust one that isn’t.", line: "I tested 20 models on simulated prices that can’t be predicted. None clearly beat a simple guess, which is the right answer." },
];
