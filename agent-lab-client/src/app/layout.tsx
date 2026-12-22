import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import "~/styles/studio-theme.css";
import { StudioFrame } from "./_components/studio-frame";
import { StudioThemeRoot } from "./_components/theme-root";
import { STUDIO_NAME } from "./_components/studio-logo";

const sans = Inter({
  variable: "--font-studio-sans",
  subsets: ["latin", "vietnamese"],
});

const serif = Source_Serif_4({
  variable: "--font-studio-serif",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: {
    default: STUDIO_NAME,
    template: `${STUDIO_NAME} | %s`,
  },
  description:
    `${STUDIO_NAME}: knowledge base, agents that read documents and query databases, Q&A with sources.`,
};

/** Khung chung: theme, font; đăng nhập và console (sidebar) nằm trong StudioFrame. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <StudioThemeRoot className={`${sans.variable} ${serif.variable}`}>
          <StudioFrame>{children}</StudioFrame>
        </StudioThemeRoot>
      </body>
    </html>
  );
}
