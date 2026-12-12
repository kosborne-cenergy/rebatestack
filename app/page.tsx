"use client";
// PLACEHOLDER by Lane A so the stream is visible end to end. Lane E replaces this file (issue #5).
import { useState } from "react";
import type { Report, RunEvent } from "@/lib/types";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default function Home() {
  const [zip, setZip] = useState("92805");
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [final, setFinal] = useState(false);
  const [running, setRunning] = useState(false);

  function run() {
    setEvents([]); setReport(null); setFinal(false); setRunning(true);
    const es = new EventSource(`/api/analyze?zip=${zip}&goal=heat_pump&applicant=property_owner&property_type=single_family&tier=standard`);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as RunEvent;
      setEvents((xs) => [...xs, e]);
      if (e.type === "report") { setReport(e.report); setFinal(e.final); if (e.final) { es.close(); setRunning(false); } }
      if (e.type === "error") { es.close(); setRunning(false); }
    };
    es.onerror = () => { es.close(); setRunning(false); };
  }

  return (
    <main className="mx-auto max-w-6xl p-6 font-sans">
      <h1 className="text-2xl font-semibold">RebateStack</h1>
      <p className="text-sm text-gray-500">California rebates you can actually get, checked today. (Lane A placeholder UI)</p>
      <div className="my-4 flex gap-2">
        <input className="rounded border px-3 py-2" value={zip} onChange={(e) => setZip(e.target.value)} aria-label="ZIP code" />
        <button className="rounded bg-black px-4 py-2 text-white disabled:opacity-50" onClick={run} disabled={running}>{running ? "Running…" : "Run"}</button>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <section aria-label="Trace" className="rounded border p-3 text-sm">
          <h2 className="mb-2 font-medium">Live trace</h2>
          <ol className="space-y-1">
            {events.filter((e) => e.type !== "report").map((e, i) => (
              <li key={i}>
                {e.type === "stage_start" && <>▶ {e.label}</>}
                {e.type === "stage_done" && <>✓ {e.label}{e.count !== undefined ? ` (${e.count})` : ""}</>}
                {e.type === "url" && <span className="text-gray-600">{e.ok ? "↳ read" : "↳ failed"} {new URL(e.url).hostname}</span>}
                {e.type === "meter" && <span className="text-gray-600">credits this run: {e.meter.run_credits} · mode: {e.meter.mode}</span>}
                {e.type === "error" && <span className="text-red-600">{e.message}</span>}
              </li>
            ))}
          </ol>
        </section>
        <section aria-label="Verdict" className="rounded border p-3 md:col-span-2">
          {!report ? <p className="text-gray-500">Run a ZIP to see the stack.</p> : (
            <>
              {report.sample && <p className="mb-2 text-xs text-amber-700">Sample data (fixtures/sample-report.json)</p>}
              <p className="text-3xl font-semibold">Up to {money(report.total)} available now</p>
              <p className="text-sm text-gray-600">{final ? "Re-checked live ✓" : "From the index · re-checking live…"}</p>
              <p className="mt-2 text-xs text-gray-600">Who serves {report.input.zip}: {report.jurisdiction.map((j) => j.name).join(" · ")}</p>
              <h3 className="mt-4 font-medium">Your money</h3>
              <ul className="space-y-2">
                {report.stack.map((s) => (
                  <li key={s.program.program_id} className="rounded bg-green-50 p-2 text-sm">
                    <b>{s.program.name}</b>: {money(s.value)}
                    {s.program.evidence[0] && <> · <a className="underline" href={s.program.evidence[0].url} target="_blank" rel="noreferrer">“{s.program.evidence[0].quote}”</a></>}
                  </li>
                ))}
              </ul>
              <h3 className="mt-4 font-medium">Traps we caught</h3>
              <ul className="space-y-2">
                {report.excluded.map((x) => (
                  <li key={x.program.program_id} className="rounded bg-red-50 p-2 text-sm"><b>{x.program.name}</b>: {x.detail}</li>
                ))}
              </ul>
              {report.new_for_you.length > 0 && <>
                <h3 className="mt-4 font-medium">New for you</h3>
                <ul>{report.new_for_you.map((c) => <li key={c.url} className="text-sm"><a className="underline" href={c.url} target="_blank" rel="noreferrer">{c.title}</a> ({c.date})</li>)}</ul>
              </>}
              <h3 className="mt-4 font-medium">Your plan</h3>
              <ol className="list-decimal pl-5 text-sm">{report.checklist.map((c, i) => <li key={i}>{c}</li>)}</ol>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
