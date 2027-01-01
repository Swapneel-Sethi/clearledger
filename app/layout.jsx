import "./globals.css";

export const metadata = {
  title: "ClearLedger — Personal CFO Agent",
  description: "Agentic personal finance decision support with verifiable tool calls, cashflow simulation, and guardrails.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
