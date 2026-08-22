"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type StepType = "navigate" | "click" | "fill" | "assertText" | "assertUrl";
type StepDraft =
  | { type: "navigate"; url: string }
  | { type: "click"; selector: string }
  | { type: "fill"; selector: string; value: string }
  | { type: "assertText"; selector: string; text: string }
  | { type: "assertUrl"; url: string };

function defaultStep(type: StepType): StepDraft {
  if (type === "navigate" || type === "assertUrl") return { type, url: "" };
  if (type === "fill") return { type, selector: "", value: "" };
  if (type === "assertText") return { type, selector: "", text: "" };
  return { type, selector: "" };
}

export default function NewBrowserTestPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState("900");
  const [failureThreshold, setFailureThreshold] = useState("2");
  const [steps, setSteps] = useState<StepDraft[]>([{ type: "navigate", url: "" }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function updateStep(index: number, next: StepDraft) {
    setSteps((current) => current.map((step, i) => (i === index ? next : step)));
  }
  function addStep() {
    setSteps((current) => [...current, defaultStep("click")]);
  }
  function removeStep(index: number) {
    setSteps((current) => current.filter((_, i) => i !== index));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      name,
      intervalSeconds: Number(intervalSeconds),
      failureThreshold: Number(failureThreshold),
      steps: steps.map((step) => ("selector" in step && step.selector === "" ? { ...step, selector: undefined } : step)),
    };
    const response = await fetch("/api/browser-tests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    setBusy(false);
    if (!response.ok) {
      const body = await response.json();
      setError(body.error ?? "Unable to create browser test.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <main className="auth wide-auth">
      <form onSubmit={submit}>
        <p className="eyebrow">New browser test</p>
        <h1>Script a user journey</h1>
        <label>Test name<input value={name} onChange={(event) => setName(event.target.value)} required placeholder="Checkout flow" /></label>
        <label>Run every<select value={intervalSeconds} onChange={(event) => setIntervalSeconds(event.target.value)}>
          <option value="300">5 minutes</option>
          <option value="900">15 minutes</option>
          <option value="3600">1 hour</option>
        </select></label>
        <label>Alert after<select value={failureThreshold} onChange={(event) => setFailureThreshold(event.target.value)}>
          <option value="1">1 failed run</option>
          <option value="2">2 consecutive failed runs</option>
          <option value="3">3 consecutive failed runs</option>
        </select></label>
        <div className="step-list">
          {steps.map((step, index) => (
            <StepRow key={index} step={step} index={index} onChange={(next) => updateStep(index, next)} onRemove={() => removeStep(index)} removable={steps.length > 1} />
          ))}
        </div>
        <button type="button" className="text-button" onClick={addStep}>+ Add step</button>
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>Create browser test</button>
      </form>
    </main>
  );
}

function StepRow({ step, index, onChange, onRemove, removable }: { step: StepDraft; index: number; onChange: (step: StepDraft) => void; onRemove: () => void; removable: boolean }) {
  const first = index === 0;
  return (
    <div className="step-row">
      <span className="step-index">{index + 1}</span>
      <select value={step.type} onChange={(event) => onChange(defaultStep(event.target.value as StepType))} disabled={first}>
        {first ? <option value="navigate">Navigate</option> : (
          <>
            <option value="click">Click</option>
            <option value="fill">Fill</option>
            <option value="assertText">Assert text</option>
            <option value="assertUrl">Assert URL</option>
          </>
        )}
      </select>
      <div className="step-fields">
        {(step.type === "navigate" || step.type === "assertUrl") && (
          <input type="url" required value={step.url} onChange={(event) => onChange({ ...step, url: event.target.value })} placeholder="https://example.com" />
        )}
        {(step.type === "click" || step.type === "fill" || step.type === "assertText") && (
          <input value={step.selector} onChange={(event) => onChange({ ...step, selector: event.target.value })} placeholder={step.type === "assertText" ? "Selector (optional)" : "CSS selector"} required={step.type !== "assertText"} />
        )}
        {step.type === "fill" && <input value={step.value} onChange={(event) => onChange({ ...step, value: event.target.value })} placeholder="Value to type" required />}
        {step.type === "assertText" && <input value={step.text} onChange={(event) => onChange({ ...step, text: event.target.value })} placeholder="Expected text" required />}
      </div>
      {removable && <button type="button" className="text-button danger step-remove" onClick={onRemove}>Remove</button>}
    </div>
  );
}
