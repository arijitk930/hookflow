import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Section } from "./section";

const items = [
  ["Passwords", "Hashed with Argon2id."],
  ["Sessions", "HTTP-only, Secure cookies in production, with CSRF protection on state-changing requests."],
  ["API keys", "Shown once and stored only as a hash. Up to 10 active keys per account."],
  ["Signing secrets", "Encrypted with AES-256-GCM; the key stays outside the database."],
  ["Destinations", "Private and local addresses are refused when an endpoint is saved and again before every attempt (SSRF checks)."],
  ["Stored responses", "Credentials in a receiver's response are masked before it is saved."],
  ["Your data only", "Every read and write is scoped to the signed-in account, with tests that try to cross accounts."],
  ["Abuse limits", "Rate limits on sign-in, ingestion, tests and retries, plus size and timeout limits."],
];

export function Security() {
  return (
    <Section
      id="security"
      eyebrow="Security"
      title="Built with safe defaults, and honest about limits"
      description="These are things the code does and the tests check. HookFlow is a portfolio project and has not been independently security reviewed."
    >
      <Stagger className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {items.map(([title, text]) => (
          <StaggerItem key={title} className="flex gap-4">
            <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />
            <div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </Section>
  );
}
