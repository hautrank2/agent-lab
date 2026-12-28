import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center hover:cursor-pointer justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-[background-color,color,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-elevation-1 hover:bg-primary-hover hover:shadow-elevation-2",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive-hover focus-visible:ring-destructive",
        outline:
          "border border-[color:var(--button-outline-border,currentColor)] bg-transparent text-[color:var(--button-outline-color)] hover:bg-current/8",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 hover:shadow-elevation-1",
        ghost:
          "hover:bg-accent hover:text-accent-foreground",
        text:
          "bg-transparent text-primary hover:bg-primary/8 hover:text-on-primary-container",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // --outline / --border are too faint for text, so those two only tint the
      // border; the other colors apply to both text and border.
      color: {
        outline:
          "[--button-outline-color:var(--foreground)] [--button-outline-border:var(--outline)]",
        border:
          "[--button-outline-color:var(--foreground)] [--button-outline-border:var(--border)]",
        primary: "[--button-outline-color:var(--primary)]",
        secondary: "[--button-outline-color:var(--secondary-foreground)]",
        destructive: "[--button-outline-color:var(--destructive)]",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      color: "outline",
      size: "default",
    },
  }
);

function Button({
  className,
  variant,
  color,
  size,
  asChild = false,
  ...props
}: Omit<React.ComponentProps<"button">, "color"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, color, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
