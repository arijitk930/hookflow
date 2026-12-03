import { Reveal } from "@/components/motion/reveal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Section } from "./section";

const questions = [
  {
    q: "Is HookFlow a hosted service?",
    a: "Not yet. It is an open-source project in active development that you run yourself with Node, PostgreSQL and Redis. The README explains how to start it.",
  },
  {
    q: "What happens when my endpoint is down?",
    a: "Temporary failures (timeouts, network errors, 408, 429 and 5xx) are retried up to five times with growing waits. After that the delivery is marked failed, and you can retry it by hand from the dashboard.",
  },
  {
    q: "Can an event be delivered twice?",
    a: "Yes. Delivery is at-least-once: if your response is lost, the event is sent again. Every attempt carries the same event ID, so receivers can ignore repeats.",
  },
  {
    q: "How do I know a request really came from HookFlow?",
    a: "Each request is signed with HMAC-SHA256 using your endpoint's secret. Verify the signature and timestamp before trusting the body. A short Node example is above.",
  },
  {
    q: "Can I send to localhost while developing?",
    a: "In development an allow-list lets you deliver to a local receiver. In production, private and local addresses are always refused.",
  },
  {
    q: "Are the numbers on the dashboard real?",
    a: "Yes. They are calculated from your stored deliveries and attempts, and the Overview explains how each figure is defined. The animation on this page is only an illustration.",
  },
];

export function Faq() {
  return (
    <Section id="faq" eyebrow="FAQ" title="Questions, answered plainly">
      <Reveal className="mx-auto max-w-2xl">
        <Accordion type="single" collapsible>
          {questions.map(({ q, a }) => (
            <AccordionItem key={q} value={q}>
              <AccordionTrigger className="text-base">{q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </Section>
  );
}
