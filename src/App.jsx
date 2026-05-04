import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";

// NOTE: Local /mnt paths won't resolve in browser builds. Replace with a hosted URL (e.g., /public/roam.png or CDN)
const ROAM_ICON_SRC = "/roam.png";

function RoamLogo({ size = "h-10 w-10", rounded = "rounded-2xl" }) {
  const [failed, setFailed] = useState(false);
  if (!ROAM_ICON_SRC || failed) {
    return (
      <div className={`${size} ${rounded} flex items-center justify-center bg-slate-950 text-white ring-1 ring-slate-200/70`}>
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
    plane: (
      <svg {...common}>
        <path d="M17.8 19.2 16 11l3.5-3.5c1.3-1.3 1.7-3 .8-3.8s-2.5-.5-3.8.8L13 8 4.8 6.2 3.5 7.5l6.6 3.2-3.8 3.8-3.1-.5-1 1 4.6 2.2L9 21.8l1-1-.5-3.1 3.8-3.8 3.2 6.6 1.3-1.3Z" />
      </svg>
    ),
    pin: (
      <svg {...common}>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
    compass: (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3 6.3-2.1Z" />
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
    globe: (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
      </svg>
    ),
    sparkles: (
      <svg {...common}>
        <path d="M9.9 4.2 8.7 8.1 4.8 9.3l3.9 1.2 1.2 3.9 1.2-3.9 3.9-1.2-3.9-1.2-1.2-3.9Z" />
        <path d="M18.5 13.5 17.8 16l-2.5.7 2.5.8.7 2.5.8-2.5 2.5-.8-2.5-.7-.8-2.5Z" />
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

const routes = [
  { from: "London", to: "Tokyo", label: "London → Tokyo", top: "34%", left: "36%", width: "34%", rotate: -12, delay: 0.1 },
  { from: "New York", to: "Paris", label: "New York → Paris", top: "42%", left: "18%", width: "30%", rotate: -18, delay: 0.8 },
  { from: "Sydney", to: "Bali", label: "Sydney → Bali", top: "67%", left: "67%", width: "18%", rotate: -36, delay: 1.4 },
  { from: "Cape Town", to: "Dubai", label: "Cape Town → Dubai", top: "62%", left: "43%", width: "26%", rotate: -42, delay: 2.1 },
];

const pins = [
  { city: "London", top: "36%", left: "38%", stat: "42 trips" },
  { city: "Tokyo", top: "39%", left: "73%", stat: "19 posts" },
  { city: "New York", top: "43%", left: "23%", stat: "31 travellers" },
  { city: "Paris", top: "40%", left: "46%", stat: "27 stories" },
  { city: "Bali", top: "62%", left: "70%", stat: "14 check-ins" },
  { city: "Cape Town", top: "69%", left: "48%", stat: "8 routes" },
];

const features = [
  {
    icon: "plane",
    title: "Track every journey",
    body: "Flights, cities, walks and trips become clean activity cards you can share.",
  },
  {
    icon: "globe",
    title: "Build your travel identity",
    body: "Your profile becomes a living map of where you have been and what you have done.",
  },
  {
    icon: "compass",
    title: "Discover what is nearby",
    body: "Find places, routes and people around you when you arrive somewhere new.",
  },
  {
    icon: "users",
    title: "Travel socially",
    body: "Follow friends, compare journeys and see the world through people you trust.",
  },
];

const activityCards = [
  {
    name: "Maya",
    avatar: "M",
    title: "London → Tokyo",
    meta: "11h 50m flight · 5,956 miles",
    detail: "First night in Shibuya. Ramen, neon and zero sleep.",
    badge: "Flight",
  },
  {
    name: "Theo",
    avatar: "T",
    title: "Lisbon coffee walk",
    meta: "4.8 km · Alfama",
    detail: "Found a tiny pastelaria tucked behind the viewpoint.",
    badge: "City walk",
  },
  {
    name: "Ari",
    avatar: "A",
    title: "Bali sunrise route",
    meta: "Ubud · 06:12 local time",
    detail: "Rice terraces before breakfast. Worth the early alarm.",
    badge: "Discover",
  },
];

function assertLandingData() {
  const requiredRoutes = routes.length >= 4;
  const requiredPins = pins.length >= 6;
  const requiredFeatures = features.length === 4;
  const requiredCards = activityCards.length === 3;
    if (!requiredRoutes || !requiredPins || !requiredFeatures || !requiredCards) {
    throw new Error("Landing page test data is incomplete.");
  }
}

assertLandingData();

function WaitlistForm({ compact = false }) {
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setJoined(true);
  }

  if (joined) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-800"
      >
        <Icon name="check" className="h-4 w-4" />
        You are on the waitlist.
      </motion.div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`flex ${compact ? "flex-col sm:flex-row" : "flex-col sm:flex-row"} gap-3`}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Enter your email"
        className="h-13 min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white/90 px-5 text-base text-slate-900 shadow-sm outline-none transition focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
      />
      <button
        type="submit"
        className="group inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-6 text-base font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:-translate-y-0.5 hover:bg-blue-700"
      >
        Join waitlist
        <Icon name="arrow" className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </button>
    </form>
  );
}

function GlobeVisual() {
  const gridLines = useMemo(() => Array.from({ length: 9 }), []);

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px] overflow-hidden rounded-full border border-white/50 bg-gradient-to-br from-blue-600 via-cyan-500 to-teal-400 p-2 shadow-2xl shadow-blue-900/25">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
        className="absolute inset-6 rounded-full border border-white/25 bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.92),rgba(255,255,255,0.08)_28%,rgba(15,23,42,0.06)_48%,rgba(15,23,42,0.25)_100%)]"
      />

      <div className="absolute inset-8 overflow-hidden rounded-full">
        {gridLines.map((_, i) => (
          <div
            key={`lat-${i}`}
            className="absolute left-0 right-0 border-t border-white/18"
            style={{ top: `${12 + i * 9}%` }}
          />
        ))}
        {gridLines.map((_, i) => (
          <div
            key={`lon-${i}`}
            className="absolute bottom-0 top-0 border-l border-white/14"
            style={{ left: `${12 + i * 9}%`, transform: `skewX(${i % 2 ? -8 : 8}deg)` }}
          />
        ))}

        <div className="absolute left-[18%] top-[30%] h-[28%] w-[20%] rounded-full bg-white/20 blur-sm" />
        <div className="absolute left-[43%] top-[35%] h-[22%] w-[17%] rounded-full bg-white/18 blur-sm" />
        <div className="absolute left-[62%] top-[52%] h-[18%] w-[24%] rounded-full bg-white/16 blur-sm" />
        <div className="absolute left-[37%] top-[60%] h-[20%] w-[16%] rounded-full bg-white/14 blur-sm" />

        {routes.map((route) => (
          <div
            key={route.label}
            className="absolute h-px origin-left bg-gradient-to-r from-white/0 via-white/90 to-white/0"
            style={{ top: route.top, left: route.left, width: route.width, transform: `rotate(${route.rotate}deg)` }}
            title={route.label}
          >
            <motion.span
              animate={{ x: [0, 90, 0], opacity: [0, 1, 0] }}
              transition={{ duration: 3.6, repeat: Infinity, delay: route.delay }}
              className="absolute -top-1 left-0 h-2 w-2 rounded-full bg-white shadow-lg shadow-white/70"
            />
          </div>
        ))}

        {pins.map((pin, index) => (
          <motion.div
            key={pin.city}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.2 + index * 0.08 }}
            className="group absolute"
            style={{ top: pin.top, left: pin.left }}
          >
            <span className="absolute -left-2 -top-2 h-4 w-4 animate-ping rounded-full bg-white/50" />
            <span className="relative block h-3 w-3 rounded-full border border-white bg-white shadow-lg" />
            <div className="pointer-events-none absolute left-4 top-1 hidden min-w-32 rounded-2xl bg-slate-950/90 px-3 py-2 text-xs text-white shadow-xl backdrop-blur group-hover:block">
              <div className="font-semibold">{pin.city}</div>
              <div className="text-white/70">{pin.stat}</div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-slate-950/30 via-transparent to-white/20" />
      <div className="absolute bottom-8 left-1/2 w-[70%] -translate-x-1/2 rounded-3xl border border-white/25 bg-white/15 p-4 text-white shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.25em] text-white/70">Live route</p>
            <p className="mt-1 text-lg font-semibold">London → Tokyo</p>
          </div>
          <div className="rounded-2xl bg-white/20 px-3 py-2 text-sm font-semibold">5,956 mi</div>
        </div>
      </div>
    </div>
  );
}

export default function RoamLandingPage() {
  return (
    <main className="min-h-screen w-full bg-slate-50 text-slate-950">
      <section className="relative w-full overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(14,165,233,0.20),transparent_30%),radial-gradient(circle_at_85%_20%,rgba(20,184,166,0.18),transparent_32%),linear-gradient(180deg,#ffffff,#f8fafc)]" />
        <div className="relative mx-auto max-w-7xl px-6 pb-20 pt-6 lg:px-8 lg:pb-28">
          <nav className="flex items-center justify-between rounded-3xl border border-white/70 bg-white/70 px-5 py-4 shadow-sm backdrop-blur">
            <div className="flex items-center gap-3">
              <RoamLogo />
              <span className="text-xl font-bold tracking-tight">Roam</span>
            </div>
            <a href="#waitlist" className="rounded-2xl bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-950 hover:text-white">
              Join waitlist
            </a>
          </nav>

          <div className="grid items-center gap-12 pt-16 lg:grid-cols-[1fr_0.95fr] lg:pt-24">
            <div>
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm font-semibold text-cyan-800"
              >
                <RoamLogo size="h-5 w-5" rounded="rounded-lg" />
                Private beta opening soon
              </motion.div>
              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 }}
                className="max-w-4xl text-5xl font-black tracking-tight text-slate-950 sm:text-6xl lg:text-7xl"
              >
                Track your journeys. Discover what’s next.
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 }}
                className="mt-6 max-w-2xl text-lg leading-8 text-slate-600 sm:text-xl"
              >
                Roam is the social travel app for logging trips, sharing routes, building your travel identity and finding what is happening around you.
              </motion.p>
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.24 }}
                className="mt-8 max-w-xl"
              >
                <WaitlistForm />
                <p className="mt-4 text-sm text-slate-500">Early access · Reserved usernames · Founding traveller badge</p>
              </motion.div>
            </div>

            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.18, duration: 0.7 }}>
              <GlobeVisual />
            </motion.div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid gap-5 md:grid-cols-4">
          {features.map((feature) => (
            <div key={feature.title} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/5">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Icon name={feature.icon} className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold">{feature.title}</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-16 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[0.85fr_1fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-600">The feed</p>
            <h2 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Travel, but readable.</h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
              Every journey becomes a clean post: route, location, story and stats. Less photo dump, more travel timeline.
            </p>
          </div>

          <div className="grid gap-4">
            {activityCards.map((card, index) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, x: 24 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.08 }}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-950 font-bold text-white">{card.avatar}</div>
                    <div>
                      <p className="font-bold">{card.name}</p>
                      <p className="text-sm text-slate-500">{card.meta}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">{card.badge}</span>
                </div>
                <div className="mt-5 rounded-2xl bg-gradient-to-r from-blue-50 via-cyan-50 to-teal-50 p-5">
                  <div className="flex items-center gap-3 text-slate-700">
                    <Icon name="plane" className="h-5 w-5 text-blue-700" />
                    <p className="text-lg font-black text-slate-950">{card.title}</p>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-slate-600">{card.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="waitlist" className="mx-auto max-w-7xl px-6 py-20 lg:px-8">
        <div className="overflow-hidden rounded-[2rem] bg-slate-950 p-8 text-white shadow-2xl shadow-slate-900/20 sm:p-12 lg:p-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_0.8fr]">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.25em] text-cyan-300">Join the beta</p>
              <h2 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">Be first to explore Roam.</h2>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
                Get early access, reserve your username and help shape the travel app before it goes public.
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/10 p-5 backdrop-blur">
              <WaitlistForm compact />
              <p className="mt-4 text-sm text-slate-300">No spam. Just launch updates and beta invites.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-4 px-6 pb-10 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div className="flex items-center gap-2 font-semibold text-slate-700">
          <RoamLogo size="h-6 w-6" rounded="rounded-lg" />
          Roam
        </div>
        <div className="flex gap-5">
          <a className="hover:text-slate-950" href="#">Privacy</a>
          <a className="hover:text-slate-950" href="#">Terms</a>
          <a className="hover:text-slate-950" href="mailto:hello@roam.example">Contact</a>
        </div>
      </footer>
    </main>
  );
}
