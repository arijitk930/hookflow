"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Field } from "./common/form-field";

export function PasswordField({ className, ...props }: Omit<ComponentProps<typeof Field>, "type" | "inputAction">) {
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide" : "Show";

  useEffect(() => () => setVisible(false), []);

  return (
    <Field
      {...props}
      type={visible ? "text" : "password"}
      className={cn("h-11 [&::-ms-reveal]:hidden", className)}
      autoCapitalize="none"
      spellCheck={false}
      inputAction={(
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-1 size-9 -translate-y-1/2 text-muted-foreground"
          aria-label={`${action} ${props.label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
      )}
    />
  );
}
