import { supabase } from "./supabaseClient";
import React, { useState } from "react";
import { motion } from "framer-motion";
import InteractiveGlobe from "./InteractiveGlobe.jsx";

const ROAM_ICON_SRC = "/roam.png";
const SUPPORT_EMAIL = "hello@roamyourworld.io";

function navigateTo(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function usePathname() {
  const [pathname, setPathname] = useState(window.location.pathname);

  React.useEffect(() => {
    const handlePop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  return pathname;
}

function RoamLogo({ size = "h-10 w-10", rounded = "rounded-2xl" }) {
  const [failed, setFailed] = useState(false);

  if (!ROAM_ICON_SRC || failed) {
    return (
      <div className={`${size} ${rounded} flex items-center justify-center bg-[#0D1B2A] text-white ring-1 ring-slate-200/70`}>
        <Icon name="globe" className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={ROAM_ICON_SRC}
      alt="Roam icon"
      onError={() => setFailed(true)}
      className={`${size} ${rounded} object-cover shadow-sm ring-1 ring-slate-200/70`}
    />
  );
}

function Icon({ name, className = "h-5 w-5" }) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };

  const icons = {
    globe: (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
      </svg>
    ),
    arrow: (
      <svg {...common}>
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
      </svg>
    ),
    check: (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
    mail: (
      <svg {...common}>
        <rect width="20" height="16" x="2" y="4" rx="2" />
        <path d="m22 7-10 6L2 7" />
      </svg>
    ),
    map: (
      <svg {...common}>
        <path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3Z" />
        <path d="M9 3v15" />
        <path d="M15 6v15" />
      </svg>
    ),
    users: (
      <svg {...common}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    spark: (
      <svg {...common}>
        <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
      </svg>
    ),
  };

  return icons[name] || icons.globe;
}

function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    if (company) return;

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setMessage("Enter an email.");
      return;
    }

    setLoading(true);
    setMessage("");

    const { error } = await supabase.from("waitlist").insert({ email: cleanedEmail });

    setLoading(false);

    if (error) {
      if (import.meta.env.DEV) {
        console.error(error);
      }

      if (
        error.code === "23505" ||
        error.message?.toLowerCase().includes("duplicate")
      ) {
        setJoined(true);
        setMessage("Already on the waitlist.");
        return;
      }

      setMessage("Unable to join waitlist right now.");
      return;
    }

    setJoined(true);
    setMessage("You’re on the waitlist.");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
      <input
        type="text"
        name="company"
        value={company}
        onChange={(e) => setCompany(e.target.value)}
        className="absolute left-[-9999px]"
        tabIndex="-1"
        autoComplete="off"
      />

      <div className="flex-1">
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setMessage("");
          }}
          placeholder="Enter your email"
          className="h-13 w-full min-w-0 rounded-2xl border border-slate-200 bg-white/95 px-5 text-base text-[#0D1B2A] shadow-sm outline-none transition focus:border-[#14B8A6] focus:ring-4 focus:ring-[#14B8A6]/15"
        />

        {message && (
          <p className={`mt-2 text-sm ${joined ? "text-[#14B8A6]" : "text-[#FF6B6B]"}`}>
            {message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="group flex h-11 items-center justify-center gap-2 rounded-xl bg-[#FF6B6B] px-4 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(255,107,107,0.16)] transition-all duration-300 hover:bg-[#ff5e5e] hover:shadow-[0_10px_24px_rgba(255,107,107,0.22)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Joining..." : joined ? "Joined" : "Join waitlist"}
        <Icon name="arrow" className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
      </button>
    </form>
  );
}

function Shell({ children, darkFooter = true }) {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#F5F5F5] text-[#0D1B2A]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_28%,rgba(255,107,107,0.16),transparent_31%),radial-gradient(circle_at_72%_40%,rgba(20,184,166,0.24),transparent_38%),radial-gradient(circle_at_86%_72%,rgba(255,159,69,0.12),transparent_35%),linear-gradient(90deg,#F5F5F5_0%,#FFFFFF_40%,rgba(245,245,245,0.72)_64%,#FFFFFF_100%)]" />
        <div className="absolute bottom-[-14%] right-[-10%] h-[38%] w-[78%] rounded-t-[100%] bg-gradient-to-t from-[#0D1B2A]/10 via-[#14B8A6]/5 to-transparent blur-sm" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        <Nav />
        {children}
        <Footer dark={darkFooter} />
      </div>
    </main>
  );
}

function Nav() {
  return (
    <nav className="flex items-center justify-between px-6 py-4 sm:px-8 lg:px-16">
      <button onClick={() => navigateTo("/")} className="flex items-center gap-3">
        <RoamLogo />
        <span className="text-xl font-black tracking-tight text-[#0D1B2A]">Roam</span>
      </button>

      <div className="hidden items-center gap-5 text-sm font-semibold text-slate-600 sm:flex">
        <button onClick={() => navigateTo("/privacy")} className="transition hover:text-[#0D1B2A]">Privacy</button>
        <button onClick={() => navigateTo("/terms")} className="transition hover:text-[#0D1B2A]">Terms</button>
        <button onClick={() => navigateTo("/support")} className="transition hover:text-[#0D1B2A]">Support</button>
      </div>

      <button
        type="button"
        onClick={() => navigateTo("/waitlist")}
        className="rounded-2xl border border-[#0D1B2A]/10 bg-white/70 px-4 py-2 text-sm font-semibold text-[#0D1B2A] shadow-sm backdrop-blur transition hover:border-[#3B82F6]/30 hover:text-[#3B82F6]"
      >
        Join waitlist
      </button>
    </nav>
  );
}

function Footer({ dark = true }) {
  const className = dark
    ? "bg-[#0D1B2A]/95 text-white/60"
    : "border-t border-slate-200/70 bg-white/45 text-slate-500 backdrop-blur";

  return (
    <footer className={`${className} px-6 py-5 text-xs sm:px-8 lg:px-16`}>
      <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className={dark ? "font-semibold text-white" : "font-semibold text-[#0D1B2A]"}>Roam</span>
          <span>© 2026</span>
          <span>Built for travellers.</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button onClick={() => navigateTo("/privacy")} className="hover:underline">Privacy</button>
          <button onClick={() => navigateTo("/terms")} className="hover:underline">Terms</button>
          <button onClick={() => navigateTo("/support")} className="hover:underline">Support</button>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:underline">{SUPPORT_EMAIL}</a>
        </div>
      </div>
    </footer>
  );
}

function HomePage() {
  return (
    <Shell>
      <section className="grid flex-1 grid-cols-1 items-center gap-6 px-6 pb-14 pt-4 sm:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:px-16 lg:pb-16 lg:pt-10">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="relative z-20 max-w-2xl"
        >
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#14B8A6]/20 bg-white/65 px-4 py-2 text-sm font-semibold text-[#0D1B2A] shadow-sm backdrop-blur">
            <RoamLogo size="h-5 w-5" rounded="rounded-lg" />
            Private beta opening soon
          </div>

          <h1 className="text-5xl font-black leading-[0.92] tracking-[-0.035em] text-[#0D1B2A] sm:text-6xl lg:text-7xl">
            Your social home
            <br />
            for every journey.
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            Capture trips, build your travel identity, and discover the world through people who’ve actually been there.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => navigateTo("/waitlist")}
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#FF6B6B] px-5 text-sm font-bold text-white shadow-[0_10px_28px_rgba(255,107,107,0.22)] transition hover:bg-[#ff5e5e]"
            >
              Join the waitlist
              <Icon name="arrow" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              onClick={() => navigateTo("/support")}
              className="inline-flex h-12 items-center justify-center rounded-2xl border border-[#0D1B2A]/10 bg-white/70 px-5 text-sm font-bold text-[#0D1B2A] shadow-sm backdrop-blur transition hover:border-[#14B8A6]/30"
            >
              Contact support
            </button>
          </div>

          <div className="mt-8 grid max-w-xl gap-3 sm:grid-cols-3">
            <FeaturePill icon="map" title="Map memories" />
            <FeaturePill icon="users" title="Social travel" />
            <FeaturePill icon="spark" title="Real discovery" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.08 }}
          className="relative flex items-center justify-center"
        >
          <div className="absolute h-[460px] w-[460px] rounded-full bg-[#14B8A6]/15 blur-3xl sm:h-[520px] sm:w-[520px]" />
          <div className="absolute h-[360px] w-[360px] rounded-full bg-[#FF6B6B]/10 blur-2xl sm:h-[430px] sm:w-[430px]" />
          <div className="relative z-10 scale-75 transition duration-500 hover:scale-[0.78] sm:scale-90 sm:hover:scale-[0.93] lg:scale-105 lg:hover:scale-[1.08]">
            <InteractiveGlobe />
          </div>
        </motion.div>
      </section>
    </Shell>
  );
}

function FeaturePill({ icon, title }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-white/80 bg-white/65 px-3 py-3 text-sm font-bold text-[#0D1B2A] shadow-sm backdrop-blur">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#14B8A6]/10 text-[#0F766E]">
        <Icon name={icon} className="h-4 w-4" />
      </span>
      {title}
    </div>
  );
}

function WaitlistPage() {
  return (
    <Shell>
      <section className="flex flex-1 items-center px-6 py-16 sm:px-8 lg:px-16">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="mx-auto w-full max-w-2xl rounded-[2rem] border border-white/80 bg-white/70 p-6 shadow-xl shadow-slate-900/5 backdrop-blur sm:p-10"
        >
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#14B8A6]/20 bg-white px-4 py-2 text-sm font-semibold text-[#0D1B2A] shadow-sm">
            <RoamLogo size="h-5 w-5" rounded="rounded-lg" />
            Early access
          </div>

          <h1 className="text-4xl font-black tracking-[-0.035em] text-[#0D1B2A] sm:text-5xl">
            Join the Roam waitlist.
          </h1>
          <p className="mt-4 text-lg leading-8 text-slate-600">
            Get early access, reserve your username, and help shape the next social travel platform.
          </p>

          <div className="mt-8">
            <WaitlistForm />
            <p className="mt-4 text-sm text-slate-500">
              Early access · Reserved usernames · Founding traveller badge
            </p>
          </div>
        </motion.div>
      </section>
    </Shell>
  );
}

function LegalPage({ type }) {
  const isPrivacy = type === "privacy";

  return (
    <Shell darkFooter={false}>
      <section className="flex-1 px-6 py-12 sm:px-8 lg:px-16">
        <article className="mx-auto max-w-3xl rounded-[2rem] border border-white/80 bg-white/75 p-6 shadow-xl shadow-slate-900/5 backdrop-blur sm:p-10">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#14B8A6]">
            Roam legal
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-[-0.035em] text-[#0D1B2A]">
            {isPrivacy ? "Privacy Policy" : "Terms of Service"}
          </h1>
          <p className="mt-3 text-sm text-slate-500">Last updated: 14 May 2026</p>

          {isPrivacy ? <PrivacyContent /> : <TermsContent />}
        </article>
      </section>
    </Shell>
  );
}

function Section({ title, children }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-black tracking-tight text-[#0D1B2A]">{title}</h2>
      <div className="mt-3 space-y-3 text-base leading-7 text-slate-600">{children}</div>
    </section>
  );
}

function PrivacyContent() {
  return (
    <>
      <Section title="Information We Collect">
        <p>We may collect:</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Account details, including email address, display name, and username.</li>
          <li>Profile details you choose to add.</li>
          <li>Travel activities and content you create, including trips, routes, places, photos, captions, journals, and map interactions.</li>
          <li>Location data where permission is granted.</li>
          <li>Social interactions such as follows, likes, comments, and profile connections.</li>
          <li>Device, browser, and app usage data.</li>
          <li>Support requests and communications.</li>
        </ul>
      </Section>

      <Section title="How We Use Information">
        <p>We use data to:</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Create and manage your account.</li>
          <li>Display your profile and content.</li>
          <li>Operate feeds, trips, maps, and community features.</li>
          <li>Personalise feeds, maps, recommendations, and discovery features.</li>
          <li>Enable social interactions and community features.</li>
          <li>Improve product performance and reliability.</li>
          <li>Prevent abuse, spam, fraud, or misuse.</li>
          <li>Communicate important service updates.</li>
        </ul>
      </Section>

      <Section title="Sharing of Information">
        <p>We do not sell personal data. We may share data with:</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Infrastructure providers, including hosting, analytics, and authentication providers.</li>
          <li>Legal authorities where required by law.</li>
          <li>Other users based on your privacy settings.</li>
        </ul>
      </Section>

      <Section title="Privacy Controls">
        <p>You may control visibility of content such as public, followers or approved users, and private. You are responsible for what you choose to publish.</p>
      </Section>

      <Section title="Data Retention">
        <p>We retain data while your account is active or where needed for legal, fraud prevention, or operational reasons.</p>
      </Section>

      <Section title="Security">
        <p>We use reasonable technical and organisational safeguards. No system is guaranteed to be fully secure.</p>
      </Section>

      <Section title="Your Rights">
        <p>Depending on your location, you may request:</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>Access to your data.</li>
          <li>Correction of inaccurate data.</li>
          <li>Deletion of your account or data.</li>
          <li>Export of certain data.</li>
        </ul>
        <p>Email <a className="font-semibold text-[#0D1B2A] underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
      </Section>

      <Section title="Children">
        <p>Roam is not intended for users under 13, or a higher minimum age where required locally.</p>
      </Section>

      <Section title="Changes">
        <p>We may update this policy. Material updates may be communicated in-app or by email.</p>
      </Section>
    </>
  );
}


function TermsContent() {
  return (
    <>
      <Section title="Overview">
        <p>
          These terms govern your use of Roam, including the website, beta access, and related services. By using Roam, you agree to use the service responsibly and lawfully.
        </p>
      </Section>
      <Section title="Beta status">
        <p>
          Roam is currently in early development. Features may change, break, or be removed as the product evolves toward public release.
        </p>
      </Section>
      <Section title="User content">
        <p>
          You are responsible for the content you add to Roam, including photos, profile information, travel memories, and location-based posts. Do not upload content you do not have the right to use.
        </p>
      </Section>
      <Section title="Acceptable use">
        <p>
          Do not misuse Roam, interfere with the service, attempt unauthorised access, scrape the platform, harass users, or post unlawful, harmful, or misleading content.
        </p>
      </Section>
      <Section title="Availability">
        <p>
          Roam is provided on an early-access basis. We aim to keep the service available, but we do not guarantee uninterrupted access during development.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          For terms or account questions, email <a className="font-semibold text-[#0D1B2A] underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
        </p>
      </Section>
    </>
  );
}

function SupportPage() {
  return (
    <Shell darkFooter={false}>
      <section className="flex flex-1 items-center px-6 py-16 sm:px-8 lg:px-16">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-[0.85fr_1.15fr]"
        >
          <div className="rounded-[2rem] border border-white/80 bg-white/75 p-6 shadow-xl shadow-slate-900/5 backdrop-blur sm:p-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#14B8A6]/10 text-[#0F766E]">
              <Icon name="mail" />
            </div>
            <h1 className="mt-6 text-4xl font-black tracking-[-0.035em] text-[#0D1B2A]">Support</h1>
            <p className="mt-4 text-lg leading-8 text-slate-600">
              Need help with Roam? Email us and we’ll get back to you as soon as possible.
            </p>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-8 inline-flex h-12 items-center justify-center rounded-2xl bg-[#0D1B2A] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#14283d]"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>

          <div className="rounded-[2rem] border border-white/80 bg-white/55 p-6 shadow-xl shadow-slate-900/5 backdrop-blur sm:p-10">
            <h2 className="text-2xl font-black tracking-tight text-[#0D1B2A]">What to include</h2>
            <div className="mt-5 space-y-4 text-base leading-7 text-slate-600">
              <p>For account, privacy, data, or beta access questions, include the email address connected to your Roam account.</p>
              <p>For bug reports, include your device, browser, screenshots where useful, and what you were trying to do.</p>
              <p>For TestFlight issues, include the Apple ID email used for beta access.</p>
            </div>
          </div>
        </motion.div>
      </section>
    </Shell>
  );
}

function NotFoundPage() {
  return (
    <Shell darkFooter={false}>
      <section className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="max-w-md text-center">
          <h1 className="text-5xl font-black tracking-[-0.035em] text-[#0D1B2A]">Page not found</h1>
          <p className="mt-4 text-slate-600">This Roam page does not exist.</p>
          <button
            onClick={() => navigateTo("/")}
            className="mt-8 inline-flex h-12 items-center justify-center rounded-2xl bg-[#0D1B2A] px-5 text-sm font-bold text-white"
          >
            Go home
          </button>
        </div>
      </section>
    </Shell>
  );
}

export default function RoamLandingPage() {
  const pathname = usePathname();

  if (pathname === "/") return <HomePage />;
  if (pathname === "/waitlist") return <WaitlistPage />;
  if (pathname === "/privacy") return <LegalPage type="privacy" />;
  if (pathname === "/terms") return <LegalPage type="terms" />;
  if (pathname === "/support") return <SupportPage />;

  return <NotFoundPage />;
}
