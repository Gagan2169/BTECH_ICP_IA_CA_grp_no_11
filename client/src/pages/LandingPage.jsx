import { Link } from 'react-router-dom';
import { ArrowRight, Check, MessageCircle, Mic, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../components/brand/BrandMark';
import { ThemeToggle } from '../components/ui/ThemeToggle';

const AUDIENCES = ['Independent shops', 'Wholesalers', 'Service businesses', 'Family-run teams'];

export const LandingPage = () => (
  <div className="min-h-screen bg-paper text-ink">
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Munim AI home">
          <BrandMark className="size-10 rounded-[12px]" />
          <span className="leading-tight">
            <span className="block font-display text-[15px] tracking-[-0.01em] text-ink">Munim AI</span>
            <span className="block text-[10.5px] text-ink/45">Customer ledger</span>
          </span>
        </Link>
        <nav aria-label="Page" className="hidden items-center gap-6 sm:flex">
          <a href="#how-it-works" className="text-[13px] font-medium text-ink/60 hover:text-ink">How it works</a>
          <a href="#businesses" className="text-[13px] font-medium text-ink/60 hover:text-ink">Who it’s for</a>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            to="/login"
            className="inline-flex h-9 items-center rounded-full bg-brand px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-brand-deep"
          >
            Sign in
          </Link>
        </div>
      </div>
    </header>

    <main id="main">
      <section id="how-it-works" className="mx-auto max-w-[1000px] px-4 pb-12 pt-12 text-center sm:px-6 sm:pt-16">
        <p className="inline-flex items-center gap-2 rounded-full border border-rule bg-paper-soft px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/60">
          <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
          A clearer way to manage khata
        </p>
        <h1 className="mx-auto mt-5 max-w-[800px] font-sans text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[52px] lg:text-[60px]">
          Your customer ledger, in one simple place.
        </h1>
        <p className="mx-auto mt-4 max-w-[660px] text-[15px] leading-relaxed text-ink/60 sm:text-[17px]">
          Track balances, record payments, and add transactions by typing or sending a Hindi voice note on WhatsApp.
        </p>

        <section
          aria-labelledby="chat-preview-title"
          className="mx-auto mt-8 max-w-[720px] overflow-hidden rounded-[20px] border border-rule bg-paper text-left shadow-sheet"
        >
          <div className="flex items-center justify-between border-b border-rule px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-brand-soft text-brand">
                <MessageCircle className="size-[17px]" aria-hidden="true" />
              </span>
              <span>
                <span id="chat-preview-title" className="block text-[13px] font-semibold text-ink">
                  Chat with Munim
                </span>
                <span className="block text-[11px] text-ink/45">Example command</span>
              </span>
            </div>
            <span className="rounded-full bg-credit-soft px-2.5 py-1 text-[10.5px] font-semibold text-credit">
              Private ledger
            </span>
          </div>

          <div className="space-y-3 bg-paper-soft/50 px-4 py-4 sm:px-5">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[12.5px] leading-relaxed text-white">
                Ramesh ko ₹500 udhaar diye
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <BrandMark className="size-7 rounded-[9px]" />
              <p className="max-w-[88%] rounded-2xl rounded-bl-md border border-rule bg-paper px-4 py-2.5 text-[12px] leading-relaxed text-ink/70">
                Munim reads the customer and amount. If a detail is unclear, it asks you to confirm before saving.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-rule px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
            <p className="flex-1 text-[12px] text-ink/45">
              Sign in to send a command and update your ledger.
            </p>
            <Link
              to="/login"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-brand px-4 text-[12px] font-semibold text-white transition-colors hover:bg-brand-deep"
            >
              Open your ledger <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[11.5px] text-ink/50">
          <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-credit" aria-hidden="true" />Customer balances</span>
          <span className="inline-flex items-center gap-1.5"><Mic className="size-3.5 text-brand" aria-hidden="true" />Hindi voice notes</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-credit" aria-hidden="true" />Confirm unclear entries</span>
        </div>
      </section>

      <section id="businesses" className="border-y border-rule bg-paper-soft/60">
        <div className="mx-auto max-w-[1120px] px-4 py-9 text-center sm:px-6">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink/40">For everyday business</p>
          <h2 className="mt-2 font-display text-[22px] tracking-[-0.02em] text-ink sm:text-[28px]">
            Built for businesses, wherever they work.
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-[12.5px] leading-relaxed text-ink/55">
            A practical khata for teams that track customer credit, payments, and balances.
          </p>
          <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCES.map((audience) => (
              <li key={audience} className="rounded-container border border-rule bg-paper px-3 py-3 text-[12px] font-medium text-ink/65">
                {audience}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-[11.5px] text-ink/45 sm:px-6">
        <span>Munim AI · Customer ledger</span>
        <Link to="/signup" className="font-semibold text-ink/65 underline decoration-ink/20 underline-offset-2 hover:text-ink">
          Create an account
        </Link>
      </footer>
    </main>
  </div>
);

export default LandingPage;
