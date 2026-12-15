import { useState, useEffect } from "react";
import {
  GitPullRequest,
  Search,
  Loader2,
  Sparkles,
  ArrowRight,
  Command,
} from "lucide-react";
import { analysisErrorMessage, INVALID_PR_URL } from "./analysis-errors";
import { Navbar } from "./components/Navbar";
import { AnalysisResults, type AnalysisData } from "./components/AnalysisResults";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

const EXAMPLE_PRS = [
  "https://github.com/fastapi/fastapi/pull/12481",
  "https://github.com/vercel/next.js/pull/72841",
  "https://github.com/facebook/react/pull/31074",
];

// Wire response from FastAPI; the API source may be absent during rollout.
interface AnalysisResponse {
  pr_url: string;
  repository: string;
  pr_number: number;
  pr_title: string;
  pr_author: string;
  created_at?: string;
  summary: string;
  analysis_source?: AnalysisData["analysisSource"];
  main_changes: string[];
  changed_files: {
    filename: string;
    status: string;
    additions: number;
    deletions: number;
    patch?: string;
  }[];
  risks: string[];
  suggested_tests: string[];
  review_checklist: string[];
  impact_level: AnalysisData["impactLevel"];
  files_changed: number;
  additions: number;
  deletions: number;
  commits: number;
}

type State = "idle" | "loading" | "result" | "error";
type View = "analyzer" | "detail" | "docs";

export default function App() {
  const [prUrl, setPrUrl] = useState("");
  const [state, setState] = useState<State>("idle");
  const [result, setResult] = useState<AnalysisData | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [view, setView] = useState<View>("analyzer");

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  function mapAnalysisToResult(analysis: AnalysisResponse): AnalysisData {
    return {
      prUrl: analysis.pr_url,
      repository: analysis.repository,
      prNumber: analysis.pr_number,
      prTitle: analysis.pr_title,
      prAuthor: analysis.pr_author,
      createdAt: analysis.created_at,

      summary: analysis.summary,
      analysisSource: analysis.analysis_source,
      highlights: analysis.main_changes,
      mainChanges: analysis.changed_files.map((file) => ({
        file: file.filename,
        description: file.status,
        additions: file.additions,
        deletions: file.deletions,
        patch: file.patch,
      })),
      risks: analysis.risks.map((risk) => ({
        level: analysis.impact_level,
        title: "Risk",
        description: risk,
      })),
      suggestedTests: analysis.suggested_tests.map((test) => ({
        category: "suggested",
        test,
      })),
      checklist: analysis.review_checklist.map((item) => ({
        item,
        passed: false,
      })),
      impactLevel: analysis.impact_level,
      impactReason: `Estimated impact level: ${analysis.impact_level}`,
      stats: {
        files: analysis.files_changed || 0,
        additions: analysis.additions || 0,
        deletions: analysis.deletions || 0,
        commits: analysis.commits || 0,
      },
    };
  }

  async function handleAnalyze() {
    if (!isValidUrl || state === "loading") return;

    setState("loading");
    setErrorMessage("");

    try {
      const response = await fetch(`${API_BASE_URL}/analyses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pr_url: prUrl.trim(),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(analysisErrorMessage(response.status, errorData));
      }

      const data: AnalysisResponse = await response.json();

      setResult(mapAnalysisToResult(data));
      setState("result");
      setView("detail");
    } catch (error) {
      console.error(error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unexpected error while analyzing the Pull Request"
      );
      setState("error");
    }
  }

  function handleUrlChange(url: string) {
    setPrUrl(url);
    if (state === "error") {
      setErrorMessage("");
      setState("idle");
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") handleAnalyze();
  }

  function handleReset() {
    setState("idle");
    setResult(null);
    setPrUrl("");
    setErrorMessage("");
    setView("analyzer");
  }

  const isValidUrl = /^https:\/\/github\.com\/[^/?#]+\/[^/?#]+\/pull\/\d+\/?(?:[?#]\S*)?$/.test(prUrl.trim());

  const showUrlHint = prUrl.trim().length > 0 && !isValidUrl;

  return (
    <div
      className="min-h-screen bg-background"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <Navbar activeView={view} onChangeView={setView} />

      <main className="mx-auto max-w-3xl px-6 pb-24 pt-28">
        {view === "analyzer" && (
          <>
            <div className="mb-8 text-center">
              <div
                className="mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5"
                style={{
                  backgroundColor: "rgba(99,102,241,0.1)",
                  border: "1px solid rgba(99,102,241,0.2)",
                }}
              >
                <Sparkles className="h-3 w-3" style={{ color: "#818cf8" }} />
                <span
                  style={{
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: "11px",
                    color: "#818cf8",
                    fontWeight: 500,
                    letterSpacing: "0.02em",
                  }}
                >
                  Pull Request Review
                </span>
              </div>

              <h1
                className="mb-2"
                style={{
                  fontSize: "28px",
                  fontWeight: 600,
                  color: "var(--foreground)",
                  letterSpacing: "-0.02em",
                  lineHeight: "1.3",
                }}
              >
                Analyze a Public GitHub Pull Request
              </h1>

              <p
                style={{
                  fontSize: "14px",
                  color: "var(--muted-foreground)",
                  lineHeight: "1.6",
                }}
              >
                Get a summary, risk assessment, suggested tests, and a review
                checklist. Results can be AI-generated or rule-based.
              </p>
            </div>

            <div
              className="mb-8 overflow-hidden rounded-xl border border-border bg-card"
              style={{
                boxShadow:
                  "0 4px 24px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.04)",
              }}
            >
              <div className="p-5">
                <div className="mb-3 flex items-center gap-2">
                  <GitPullRequest
                    className="h-4 w-4"
                    style={{ color: "#6366f1" }}
                  />
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: 500,
                      color: "var(--foreground)",
                    }}
                  >
                    Pull Request URL
                  </span>

                  <div
                    className="ml-auto flex items-center gap-1 rounded px-2 py-0.5"
                    style={{
                      backgroundColor: "var(--secondary)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <Command
                      className="h-2.5 w-2.5"
                      style={{ color: "var(--muted-foreground)" }}
                    />
                    <span
                      style={{
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: "10px",
                        color: "var(--muted-foreground)",
                      }}
                    >
                      Enter
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                      style={{ color: "var(--muted-foreground)" }}
                    />

                    <input
                      type="text"
                      aria-label="Pull Request URL"
                      aria-invalid={showUrlHint}
                      aria-describedby={showUrlHint ? "pr-url-hint" : undefined}
                      value={prUrl}
                      onChange={(e) => handleUrlChange(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="https://github.com/owner/repo/pull/123"
                      disabled={state === "loading"}
                      className="w-full rounded-lg py-2.5 pl-9 pr-4 outline-none transition-all disabled:opacity-50"
                      style={{
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: "12.5px",
                        backgroundColor: "var(--secondary)",
                        border: `1px solid ${
                          isValidUrl
                            ? "rgba(99,102,241,0.4)"
                            : "var(--border)"
                        }`,
                        color: "var(--foreground)",
                        boxShadow: isValidUrl
                          ? "0 0 0 3px rgba(99,102,241,0.08)"
                          : "none",
                      }}
                    />
                  </div>

                  <button
                    onClick={handleAnalyze}
                    disabled={!isValidUrl || state === "loading"}
                    className="flex items-center gap-2 rounded-lg px-5 py-2.5 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    style={{
                      backgroundColor:
                        isValidUrl && state !== "loading"
                          ? "#6366f1"
                          : "var(--secondary)",
                      color:
                        isValidUrl && state !== "loading"
                          ? "#ffffff"
                          : "var(--muted-foreground)",
                      border: "1px solid transparent",
                      fontSize: "13px",
                      fontWeight: 500,
                      boxShadow:
                        isValidUrl && state !== "loading"
                          ? "0 2px 12px rgba(99,102,241,0.35)"
                          : "none",
                    }}
                  >
                    {state === "loading" ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Analyzing</span>
                      </>
                    ) : (
                      <>
                        <span>Analyze</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>

                {showUrlHint && (
                  <p id="pr-url-hint" className="mt-3 text-xs text-red-300">
                    {INVALID_PR_URL}
                  </p>
                )}

                {state === "idle" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      style={{
                        fontSize: "11px",
                        color: "var(--muted-foreground)",
                      }}
                    >
                      Try an example:
                    </span>

                    {EXAMPLE_PRS.map((url) => {
                      const match = url.match(
                        /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/
                      );
                      const label = match
                        ? `${match[1]}/${match[2]} #${match[3]}`
                        : url;

                      return (
                        <button
                          key={url}
                          onClick={() => handleUrlChange(url)}
                          className="rounded-md px-2.5 py-1 transition-colors hover:bg-secondary"
                          style={{
                            fontFamily: "'Geist Mono', monospace",
                            fontSize: "10.5px",
                            color: "#818cf8",
                            backgroundColor: "rgba(99,102,241,0.08)",
                            border: "1px solid rgba(99,102,241,0.18)",
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {state === "loading" && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-5">
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: "#6366f1" }}
                />
                <span
                  style={{
                    fontSize: "13px",
                    color: "var(--muted-foreground)",
                  }}
                >
                  Analyzing pull request… The first request after inactivity can take a minute.
                </span>
              </div>
            )}

            {state === "error" && (
              <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
                <p style={{ color: "#fca5a5", fontSize: "13px" }}>
                  {errorMessage}
                </p>
              </div>
            )}
          </>
        )}

        {view === "docs" && (
          <div className="rounded-xl border border-border bg-card p-5">
            <h2
              style={{
                fontSize: "18px",
                fontWeight: 600,
                color: "var(--foreground)",
                marginBottom: "12px",
              }}
            >
              Project Docs
            </h2>

            <p
              style={{
                fontSize: "13px",
                color: "var(--muted-foreground)",
                lineHeight: "1.7",
              }}
            >
              AI PR Analyzer is a fullstack developer tool that analyzes public
              GitHub Pull Requests using a FastAPI backend, GitHub API,
              OpenAI integration, fallback logic, PostgreSQL persistence, and a
              React dashboard.
            </p>
          </div>
        )}

        {view === "detail" && result && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-green-400" />
                <span
                  style={{
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: "11px",
                    color: "var(--muted-foreground)",
                  }}
                >
                  Analysis detail
                </span>
              </div>

              <button
                onClick={handleReset}
                className="rounded-md px-3 py-1.5 text-xs transition-colors hover:bg-secondary"
                style={{
                  color: "var(--muted-foreground)",
                  border: "1px solid var(--border)",
                  fontSize: "12px",
                }}
              >
                Analyze another PR
              </button>
            </div>

            <AnalysisResults data={result} />
          </div>
        )}
      </main>
    </div>
  );
}