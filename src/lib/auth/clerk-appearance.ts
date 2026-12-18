import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/nextjs";

type ClerkAppearance = NonNullable<
  ComponentProps<typeof ClerkProvider>["appearance"]
>;

/**
 * Shared Clerk theme.
 *
 * `cssLayerName` puts Clerk's own styles inside the `clerk` cascade layer
 * (declared before Tailwind's `utilities` layer in `globals.css`) so the
 * Tailwind classes below win without `!important` hacks. That is what fixes
 * the misaligned/overflowing default card and lets us hide the duplicate
 * Clerk footer.
 */
export const clerkAppearance = {
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorDanger: "var(--destructive)",
    colorSuccess: "var(--success)",
    colorWarning: "var(--warning)",
    colorNeutral: "var(--foreground)",
    colorForeground: "var(--foreground)",
    colorMuted: "var(--muted)",
    colorMutedForeground: "var(--muted-foreground)",
    colorBackground: "var(--card)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorBorder: "var(--border)",
    colorRing: "var(--ring)",
    colorShadow: "oklch(0.215 0.045 258)",
    fontFamily: "var(--font-cairo), sans-serif",
    fontFamilyButtons: "var(--font-cairo), sans-serif",
    fontFamilyMono: "var(--font-mono)",
    borderRadius: "0.8rem",
    spacing: "1rem",
    fontSize: "0.875rem",
  },
  elements: {
    rootBox: "w-full",
    cardBox: "w-full shadow-none",
    card: "w-full gap-5 border-0 bg-transparent p-0 shadow-none",

    header: "gap-1.5",
    headerTitle:
      "font-heading text-2xl font-black tracking-tight text-foreground",
    headerSubtitle: "text-sm leading-relaxed text-muted-foreground",

    main: "gap-5",

    socialButtonsRoot: "w-full",
    socialButtons: "w-full",
    socialButtonsBlockButton:
      "h-11 w-full rounded-xl border border-input bg-background text-foreground shadow-sm transition-colors hover:bg-muted/70",
    socialButtonsBlockButtonText: "text-sm font-semibold",
    socialButtonsProviderIcon: "size-5",

    dividerRow: "my-1",
    dividerLine: "bg-border",
    dividerText: "text-xs font-medium text-muted-foreground",

    form: "gap-4",
    formFieldRow: "gap-1.5",
    formField: "gap-1.5",
    formFieldLabelRow: "mb-1.5",
    formFieldLabel: "text-sm font-medium text-foreground",
    formFieldInput:
      "h-11 w-full rounded-xl border border-input bg-background/60 px-3.5 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40",
    formFieldInputGroup: "rounded-xl",
    formFieldInputShowPasswordButton: "text-muted-foreground hover:text-foreground",
    formFieldInputShowPasswordIcon: "size-4",
    formFieldAction: "text-xs font-medium text-primary hover:text-primary/80",
    formFieldErrorText: "text-xs text-destructive",
    formFieldHintText: "text-xs text-muted-foreground",
    formFieldWarningText: "text-xs text-warning",
    formFieldSuccessText: "text-xs text-success",

    formButtonPrimary:
      "h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-colors hover:bg-primary/90",
    formButtonReset: "text-xs font-medium text-primary",

    alert: "rounded-xl border border-destructive/30 bg-destructive/10 p-3",
    alertText: "text-xs text-destructive",

    identityPreview: "rounded-xl border border-input bg-muted/40",
    identityPreviewText: "text-sm font-medium",
    identityPreviewEditButton: "text-xs font-medium text-primary",

    otpCodeFieldInput:
      "h-12 w-12 rounded-xl border border-input bg-background/60 text-base font-semibold",
    formResendCodeLink: "text-xs font-medium text-primary",

    // The auth pages render their own localized footer link and trust note.
    footer: "hidden",
    footerAction: "hidden",
    footerItem: "hidden",
    logoBox: "hidden",
    logoImage: "hidden",
  },
} satisfies ClerkAppearance;
