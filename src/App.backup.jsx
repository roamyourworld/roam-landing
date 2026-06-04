import { supabase } from "./supabaseClient";
import React, { useState } from "react";
import { motion } from "framer-motion";
import InteractiveGlobe from "./InteractiveGlobe.jsx";

const ROAM_ICON_SRC = "/roam.png";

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

    // Honeypot: real users never see/fill this field.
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
      console.error(error);

      if (error.code === "23505" || error.message?.includes("duplicate")) {
        setJoined(true);
        setMessage("Already on the waitlist.");
        return;
      }

      setMessage("Something went wrong.");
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

        <Icon
          name="arrow"
          className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5"
        />
      </button>
    </form>
  );
}

export default function RoamLandingPage() {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#F5F5F5] text-[#0D1B2A]">
      {/* Background atmosphere */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_28%,rgba(255,107,107,0.16),transparent_31%),radial-gradient(circle_at_72%_40%,rgba(20,184,166,0.26),transparent_38%),radial-gradient(circle_at_86%_72%,rgba(255,159,69,0.12),transparent_35%),linear-gradient(90deg,#F5F5F5_0%,#FFFFFF_40%,rgba(245,245,245,0.72)_64%,#FFFFFF_100%)]" />
        <div className="absolute bottom-0 right-0 h-[42%] w-[76%] bg-[linear-gradient(165deg,transparent_0%,transparent_48%,rgba(13,27,42,0.04)_49%,transparent_51%),linear-gradient(150deg,transparent_0%,transparent_58%,rgba(20,184,166,0.10)_59%,transparent_61%)]" />
        <div className="absolute bottom-[-14%] right-[-10%] h-[38%] w-[78%] rounded-t-[100%] bg-gradient-to-t from-[#0D1B2A]/10 via-[#14B8A6]/5 to-transparent blur-sm" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        <nav className="flex items-center justify-between px-6 py-4 sm:px-8 lg:px-16">
          <div className="flex items-center gap-3">
            <RoamLogo />
            <span className="text-xl font-black tracking-tight text-[#0D1B2A]">Roam</span>
          </div>

          <button
            type="button"
            onClick={() => {
              document.querySelector('input[type="email"]')?.focus();
            }}
            className="rounded-2xl border border-[#0D1B2A]/10 bg-white/70 px-4 py-2 text-sm font-semibold text-[#0D1B2A] shadow-sm backdrop-blur transition hover:border-[#3B82F6]/30 hover:text-[#3B82F6]"
          >
            Join waitlist
          </button>
        </nav>

        <section className="grid flex-1 grid-cols-1 items-center gap-6 px-6 pb-14 pt-4 sm:px-8 lg:grid-cols-[0.95fr_1.05fr] lg:px-16 lg:pb-20 lg:pt-10">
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
              Track your journeys.
              <br />
              Discover what’s next.
            </h1>

            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
              Track trips, meet travellers, and build your travel identity.
            </p>

            <div id="waitlist" className="mt-8 max-w-xl">
              <WaitlistForm />
              <p className="mt-4 text-sm text-slate-500">
                Early access · Reserved usernames · Founding traveller badge
              </p>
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

        <footer className="bg-[#0D1B2A]/95 px-6 py-3 text-xs text-white/60 sm:px-8 lg:px-16">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <span className="font-semibold text-white">Roam</span>
            <span>Built for travellers.</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
