import { ArrowRight, ArrowUpRight, BookOpen, Code2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const questions = [
  {
    id: "hosting",
    question: "How do I run HookFlow?",
    answer: "HookFlow is self-hosted. Run it with Node.js, PostgreSQL, and Redis, then register an account on your instance.",
  },
  {
    id: "retries",
    question: "What happens when my endpoint is down?",
    answer: "HookFlow retries temporary failures up to four times, with longer waits between attempts. If those attempts fail, you can retry the delivery from the dashboard.",
  },
  {
    id: "duplicates",
    question: "Can an event be delivered twice?",
    answer: "Yes. A receiver might process an event even if its response gets lost. HookFlow sends the same event ID with each attempt, so your receiver can safely ignore duplicates.",
  },
  {
    id: "signatures",
    question: "How do I verify that a webhook came from HookFlow?",
    answer: "Use your endpoint secret to verify the HMAC-SHA256 signature against the timestamp and raw request body. Check the timestamp for freshness before processing the event.",
  },
  {
    id: "localhost",
    question: "Can I test with a receiver on localhost?",
    answer: "Yes. In development, add your local receiver’s host and port to the allowlist. Production deliveries require a publicly reachable endpoint.",
  },
  {
    id: "metrics",
    question: "Where do the dashboard numbers come from?",
    answer: "The dashboard calculates delivery volume, success rate, response time, and endpoint health from your stored deliveries and attempts.",
  },
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-24 py-12 sm:py-16">
      <div className="mx-auto grid max-w-6xl gap-7 px-4 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-14">
        <div>
          <h2 id="faq-title" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Frequently asked questions
          </h2>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5 lg:mt-7 lg:flex-col lg:items-start">
            <a
              href="https://github.com/arijitk930/hookflow#run-it-locally"
              className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-link hover:underline"
            >
              <BookOpen aria-hidden className="size-4 shrink-0" />
              Read the setup guide
              <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
            </a>
            <a
              href="#developers"
              className="inline-flex items-center gap-2 rounded-sm text-sm font-medium text-link hover:underline"
            >
              <Code2 aria-hidden className="size-4 shrink-0" />
              See integration examples
              <ArrowRight aria-hidden className="size-3.5 shrink-0" />
            </a>
          </div>
        </div>
        <Accordion
          type="single"
          defaultValue="hosting"
          collapsible
          className="min-w-0 gap-2.5 motion-reduce:[&_[data-slot=accordion-content]]:animate-none"
        >
          {questions.map(({ id, question, answer }) => (
            <AccordionItem
              key={id}
              value={id}
              className="rounded-xl border bg-card data-[state=open]:border-primary/30 data-[state=open]:bg-accent/35 motion-safe:transition-colors"
            >
              <AccordionTrigger className="items-center gap-4 rounded-xl px-4 py-4 text-base leading-snug hover:bg-muted/45 hover:no-underline sm:px-5">
                {question}
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-4 leading-relaxed text-pretty text-muted-foreground sm:px-5">
                <p>{answer}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
