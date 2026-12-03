import Link from "next/link";
import { Logo } from "@/components/logo";
import { routes } from "@/lib/routes";

const REPOSITORY = "https://github.com/arijitk930/hookflow";

export function SiteFooter() {
  return (
    <footer>
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 pt-4 pb-12 sm:px-6 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-sm text-muted-foreground">
            Webhook delivery and monitoring for developers. HookFlow is a portfolio project in
            active development, not a hosted service.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-6 text-sm sm:gap-16">
          <div className="flex flex-col gap-2">
            <p className="font-medium">Product</p>
            <a href="#how-it-works" className="text-muted-foreground hover:text-foreground">Walkthrough</a>
            <a href="#developers" className="text-muted-foreground hover:text-foreground">Integration</a>
            <a href="#faq" className="text-muted-foreground hover:text-foreground">FAQ</a>
          </div>
          <div className="flex flex-col gap-2">
            <p className="font-medium">Project</p>
            <Link href={routes.login} className="text-muted-foreground hover:text-foreground">Sign in</Link>
            <Link href={routes.register} className="text-muted-foreground hover:text-foreground">Create account</Link>
            <a href={REPOSITORY} className="text-muted-foreground hover:text-foreground">Source on GitHub</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
