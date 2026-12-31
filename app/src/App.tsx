import { Component, Suspense, lazy, useEffect, type ReactNode } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { Landing } from "./pages/Landing";
import { Connect } from "./parts/Connect";
import { Footer, Nav } from "./parts/Frame";
import { Chair } from "./art/Chair";

const HandoverPage = lazy(() => import("./pages/HandoverPage"));
const ClubPage = lazy(() => import("./pages/ClubPage"));
const ClubsPage = lazy(() => import("./pages/ClubsPage"));
const Found = lazy(() => import("./pages/Found"));
const Check = lazy(() => import("./pages/Check"));
const Give = lazy(() => import("./pages/Give"));
const Cases = lazy(() => import("./pages/Cases"));
const Move = lazy(() => import("./pages/Move"));
const Break = lazy(() => import("./pages/Break"));
const Proof = lazy(() => import("./pages/Proof"));

/** A page that breaks says so and offers a way back. */
class Net extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    if (/dynamically imported|module script|preload/i.test(this.state.error.message))
      return (
        <Empty title="Part of this page did not arrive">
          <p>The connection dropped, or a new version came out while this tab was open. Nothing was sent.</p>
          <a className="btn" href={location.href}>
            Load it again
          </a>
        </Empty>
      );
    return (
      <Empty title="This page stopped working">
        <p>{this.state.error.message}</p>
        <a className="btn" href="/">
          Back to the start
        </a>
      </Empty>
    );
  }
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="wrap empty" id="main">
      <svg viewBox="-90 -215 180 230" width="150" aria-hidden="true">
        <Chair />
      </svg>
      <h1>{title}</h1>
      {children}
    </main>
  );
}

export function App() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav />
      <Net key={pathname}>
        <Suspense
          fallback={
            <main className="wrap loading" id="main">
              <p role="status">Opening…</p>
            </main>
          }
        >
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/handover" element={<HandoverPage />} />
            <Route path="/clubs" element={<ClubsPage />} />
            <Route path="/club/:address" element={<ClubPage />} />
            <Route path="/found" element={<Found />} />
            <Route path="/move" element={<Move />} />
            <Route path="/check" element={<Check />} />
            <Route path="/give" element={<Give />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/break" element={<Break />} />
            <Route path="/proof" element={<Proof />} />
            <Route
              path="*"
              element={
                <Empty title="Nobody sits here">
                  <p>There is no page at this address.</p>
                  <Link className="btn" to="/">
                    Back to the start
                  </Link>
                </Empty>
              }
            />
          </Routes>
        </Suspense>
      </Net>
      <Footer />
      <Connect />
    </MotionConfig>
  );
}
