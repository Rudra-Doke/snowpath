import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  CloudSnow,
  Compass,
  Flag,
  Layers3,
  Map,
  MapPin,
  MessageSquare,
  Navigation,
  Route,
  Search,
  ShieldCheck,
  Snowflake,
} from "lucide-react";

import MapView from "@/components/MapView";

import ApiStatus from "@/components/ApiStatus";

const navigation = [
  { label: "Explore", href: "#explore", icon: Compass },
  { label: "Plan a route", href: "#route-planning", icon: Route },
  { label: "Hazard reports", href: "#reports", icon: Flag },
  { label: "Route feedback", href: "#feedback", icon: MessageSquare },
];

function DataSource({
                      icon: Icon,
                      title,
                      detail,
                      status,
                      connected = false,
                    }: {
  icon: typeof Map;
  title: string;
  detail: string;
  status: string;
  connected?: boolean;
}) {
  return (
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 py-4 last:border-0">
        <div className="flex min-w-0 gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDF5F6] text-[#26785B]">
            <Icon size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#183748]">{title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
          </div>
        </div>

        <span
            className={`mt-1 flex shrink-0 items-center gap-1.5 text-[11px] font-semibold ${
                connected ? "text-[#26785B]" : "text-[#A66A2D]"
            }`}
        >
        <span
            className={`h-1.5 w-1.5 rounded-full ${
                connected ? "bg-[#26785B]" : "bg-[#D49A4A]"
            }`}
        />
          {status}
      </span>
      </div>
  );
}

export default function Home() {
  return (
      <main className="min-h-screen bg-[#F4F7F8] text-[#183748]">
        <div className="min-h-screen lg:flex">
          {/* Sidebar */}
          <aside className="hidden w-[258px] shrink-0 flex-col bg-[#153C52] text-white lg:flex">
            <div className="flex h-[82px] items-center gap-3 border-b border-white/10 px-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D9EFF3] text-[#153C52]">
                <Snowflake size={24} />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-[0.12em]">
                  SNOWPATH
                </h1>
                <p className="text-[10px] tracking-[0.16em] text-[#B9D2DC]">
                  ACCESSIBILITY INTELLIGENCE
                </p>
              </div>
            </div>

            <div className="px-4 pt-8">
              <p className="px-3 text-[10px] font-bold tracking-[0.18em] text-[#9CBAC8]">
                WORKSPACE
              </p>

              <nav className="mt-3 space-y-1">
                {navigation.map((item, index) => {
                  const Icon = item.icon;

                  return (
                      <a
                          key={item.label}
                          href={item.href}
                          className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                              index === 0
                                  ? "bg-white/12 font-semibold text-white"
                                  : "text-[#C5D7DF] hover:bg-white/8 hover:text-white"
                          }`}
                      >
                        <Icon size={18} />
                        {item.label}
                        {index === 0 && (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#8BC6A7]" />
                        )}
                      </a>
                  );
                })}
              </nav>

              <p className="mt-9 px-3 text-[10px] font-bold tracking-[0.18em] text-[#9CBAC8]">
                INFORMATION
              </p>

              <a
                  href="#data-coverage"
                  className="mt-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#C5D7DF] transition hover:bg-white/8 hover:text-white"
              >
                <Layers3 size={18} />
                Data coverage
              </a>

              <a
                  href="#about"
                  className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#C5D7DF] transition hover:bg-white/8 hover:text-white"
              >
                <CircleHelp size={18} />
                About SNOWPATH
              </a>
            </div>

            <div className="mt-auto p-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-[#D9EFF3]">
                  <ShieldCheck size={17} />
                  <span className="text-xs font-semibold">
                  Evidence before certainty
                </span>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#B9D2DC]">
                  Missing information never means a route is safe.
                </p>
              </div>

              <p className="px-2 pt-5 text-[10px] text-[#9CBAC8]">
                PILOT WORKSPACE · MADISON, USA
              </p>
            </div>
          </aside>

          {/* Main workspace */}
          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">
              <div className="flex items-center gap-3 lg:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#153C52] text-[#D9EFF3]">
                  <Snowflake size={21} />
                </div>
                <span className="font-bold tracking-wider">SNOWPATH</span>
              </div>

              <div className="hidden max-w-md flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-[#F8FAFB] px-4 py-2.5 md:flex">
                <Search size={17} className="text-slate-400" />
                <span className="text-sm text-slate-400">
                Search locations in Madison...
              </span>
                <span className="ml-auto rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-400">
                MAP
              </span>
              </div>

              <div className="ml-auto flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-full border border-[#DCEAE6] bg-[#F2F8F5] px-3 py-2 sm:flex">
                  <span className="h-2 w-2 rounded-full bg-[#26785B]" />
                  <span className="text-xs font-semibold text-[#26785B]">
                  Pilot environment
                </span>
                </div>

                <button
                    type="button"
                    aria-label="Help"
                    className="rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50"
                >
                  <CircleHelp size={18} />
                </button>

                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D9EFF3] text-sm font-bold text-[#153C52]">
                  S
                </div>
              </div>
            </header>

            <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
              {/* Page heading */}
              <section
                  id="explore"
                  className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
              >
                <div>
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-[#26785B]">
                    <MapPin size={14} />
                    MADISON, WISCONSIN · UNITED STATES
                  </div>

                  <h2 className="text-3xl font-bold tracking-tight text-[#153C52] md:text-[34px]">
                    Accessibility explorer
                  </h2>

                  <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                    Explore pedestrian geography and build a clearer picture
                    of winter accessibility conditions.
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#DCE7EA] bg-white px-3 py-2.5 text-xs font-medium text-slate-600">
                  <Map size={16} className="text-[#26785B]" />
                  Madison pilot area
                  <ChevronDown size={14} className="text-slate-400" />
                </div>
              </section>

              {/* Main grid */}
              <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                {/* Map workspace */}
                <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_3px_18px_rgba(21,60,82,0.04)]">
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-semibold text-[#153C52]">
                        Madison pedestrian map
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Real-world street geography · OpenStreetMap
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-full bg-[#F0F7F3] px-3 py-1.5 text-[11px] font-semibold text-[#26785B]">
                      <CheckCircle2 size={13} />
                      Base map configured
                    </span>
                    </div>
                  </div>

                  <div className="bg-[#EAF1F2] p-2">
                    <MapView />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <p className="text-[11px] text-slate-500">
                      Map data © OpenStreetMap contributors
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Accessibility overlays pending integration
                    </p>
                  </div>
                </section>

                {/* Right information column */}
                <aside className="space-y-5">
                  <ApiStatus />

                  <section
                      id="route-planning"
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_3px_18px_rgba(21,60,82,0.04)]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-[#153C52]">
                        Plan a route
                      </h3>
                      <Route size={19} className="text-[#26785B]" />
                    </div>

                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Compare pedestrian routes using accessibility and
                      winter-condition information.
                    </p>

                    <div className="mt-5 space-y-3">
                      <div className="rounded-xl border border-slate-200 bg-[#F9FBFB] p-3">
                        <p className="text-[10px] font-bold tracking-wider text-slate-400">
                          STARTING POINT
                        </p>
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                          <MapPin size={16} className="text-[#26785B]" />
                          Select on the map
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-[#F9FBFB] p-3">
                        <p className="text-[10px] font-bold tracking-wider text-slate-400">
                          DESTINATION
                        </p>
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                          <Flag size={16} className="text-[#B75D35]" />
                          Choose destination
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFF8ED] p-3">
                      <AlertTriangle
                          size={16}
                          className="mt-0.5 shrink-0 text-[#B75D35]"
                      />
                      <p className="text-xs leading-5 text-[#87552A]">
                        Route comparison becomes available after routing
                        integration is connected.
                      </p>
                    </div>

                    <button
                        type="button"
                        disabled
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#153C52] px-4 py-3 text-sm font-semibold text-white opacity-50"
                    >
                      <Navigation size={16} />
                      Compare routes
                    </button>
                  </section>

                  <section
                      id="data-coverage"
                      className="rounded-2xl border border-slate-200 bg-white px-5 pt-5 shadow-[0_3px_18px_rgba(21,60,82,0.04)]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-[#153C52]">
                        Data coverage
                      </h3>
                      <Layers3 size={18} className="text-[#26785B]" />
                    </div>

                    <DataSource
                        icon={Map}
                        title="OpenStreetMap"
                        detail="Street and pedestrian geography"
                        status="Configured"
                        connected
                    />

                    <DataSource
                        icon={Compass}
                        title="Project Sidewalk"
                        detail="Accessibility observations"
                        status="Pending"
                    />

                    <DataSource
                        icon={CloudSnow}
                        title="Winter hazards"
                        detail="Snow, ice and blocked ramps"
                        status="Pending"
                    />

                    <div id="reports">
                      <DataSource
                          icon={Flag}
                          title="Hazard reports"
                          detail="Community-submitted observations"
                          status="Pending"
                      />
                    </div>

                    <div id="feedback">
                      <DataSource
                          icon={MessageSquare}
                          title="Route feedback"
                          detail="Passability and route experiences"
                          status="Pending"
                      />
                    </div>
                  </section>
                </aside>
              </div>

              {/* Trust and transparency */}
              <section
                  id="about"
                  className="flex flex-col gap-3 rounded-2xl border border-[#D7E6E6] bg-[#EDF5F4] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#26785B]">
                  <ShieldCheck size={21} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[#153C52]">
                    Evidence before certainty
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Missing reports do not mean a sidewalk is clear.
                    SNOWPATH will communicate data freshness, coverage and
                    uncertainty instead of guaranteeing route safety.
                  </p>
                </div>

                <a
                    href="#data-coverage"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#26785B] hover:underline"
                >
                  View data coverage
                  <ArrowUpRight size={14} />
                </a>
              </section>

              <footer className="flex flex-col justify-between gap-2 pb-4 text-[11px] text-slate-400 sm:flex-row">
                <span>SNOWPATH · Winter-aware accessibility intelligence</span>
                <span>Madison pilot · Data integrations in progress</span>
              </footer>
            </div>
          </div>
        </div>
      </main>
  );
}
