import { useId, useState, type ReactNode } from "react";
import type { HopperData } from "../../core/model";
import { Dialog } from "../../components/controls";
import { ArrowRightIcon, ClockIcon, HandoffIcon, PlusIcon } from "../../components/icons";
import { HopperLogo } from "../../components/marks/HopperLogo";
import { ProviderMark } from "../../components/marks/ProviderMark";
import d from "../dialogs.module.css";
import styles from "./IntroDialog.module.css";

interface Step {
  title: string;
  art: ReactNode;
  body: ReactNode;
  tip?: ReactNode;
}

/** A short tour on first start. Skipping or finishing marks it as seen. */
export function IntroDialog({
  data,
  onClose,
  onAddAccount,
}: {
  data: HopperData;
  onClose(): void;
  onAddAccount(): void;
}) {
  const titleId = useId();
  const [index, setIndex] = useState(0);
  const hop = data.settings.shortcuts.hop;
  const builtins = data.providers.filter((p) => ["claude", "chatgpt", "gemini"].includes(p.id));

  const steps: Step[] = [
    {
      title: "Welcome to Hopper",
      art: (
        <div className={styles.marks}>
          {builtins.map((p) => (
            <span key={p.id} className={styles.mark}>
              <ProviderMark provider={p} size={34} />
            </span>
          ))}
        </div>
      ),
      body: (
        <p>
          When one AI account hits its usage limit, Hopper remembers when it comes back and opens the next one that is
          ready. Your logins stay in your browser, and Hopper never sees passwords or cookies.
        </p>
      ),
    },
    {
      title: "Add your accounts",
      art: <PlusIcon size={40} />,
      body: (
        <p>
          Each account gets its own private browser space. Sign in there once and it stays signed in, so every account
          opens as itself and you never sign out of another.
        </p>
      ),
      tip: (
        <>
          Typing passwords again? Turn on Brave Sync or add your password manager's extension in each space, then
          autofill works there too.
        </>
      ),
    },
    {
      title: "When you hit a limit",
      art: <ClockIcon size={40} />,
      body: (
        <p>
          Press <b>Limit hit</b> and pick when the account resets, or paste the limit message and Hopper reads the time
          from it. The account rests until then and tells you when it is back.
        </p>
      ),
      tip: <>Private spaces in Brave and Edge notice the limit message for you and start the cooldown on their own.</>,
    },
    {
      title: "Hop to the next one",
      art: <ArrowRightIcon size={40} />,
      body: (
        <p>
          <b>Hop</b> opens the next ready account, already signed in. It works from the window, from the tray icon
          {hop ? (
            <>
              {" "}
              and from anywhere with <kbd className={styles.kbd}>{hop}</kbd>
            </>
          ) : null}
          .
        </p>
      ),
    },
    {
      title: "Hand the work over",
      art: <HandoffIcon size={40} />,
      body: (
        <p>
          <b>Handoff</b> packs up where you are, with your project brief, so a different assistant can pick it up
          without starting from scratch.
        </p>
      ),
      tip: <>You can see this tour again from Settings, under About.</>,
    },
  ];

  const step = steps[index];
  const last = index === steps.length - 1;
  const noAccounts = data.accounts.length === 0;

  return (
    <Dialog open onClose={onClose} labelledBy={titleId}>
      <div className={d.shell}>
        <header className={d.header}>
          <span className={d.headerIcon} aria-hidden="true">
            <HopperLogo size={48} title="" />
          </span>
          <div>
            <p className={styles.eyebrow}>
              Step {index + 1} of {steps.length}
            </p>
            <h2 id={titleId} className={`${d.title} ${styles.title}`}>
              {step.title}
            </h2>
          </div>
        </header>

        <div className={d.body}>
          <div className={styles.step} key={index}>
            <span className={styles.art} aria-hidden="true">
              {step.art}
            </span>
            <div className={styles.text}>{step.body}</div>
          </div>
          {/* Always rendered, so the dialog keeps one height and Next stays put. */}
          <p className={styles.tip} hidden={!step.tip}>
            {step.tip}
          </p>
          <ol className={styles.dots} aria-label="Steps">
            {steps.map((s, i) => (
              <li key={s.title}>
                <button
                  type="button"
                  className={styles.dot}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Step ${i + 1}: ${s.title}`}
                  onClick={() => setIndex(i)}
                />
              </li>
            ))}
          </ol>
        </div>

        <footer className={d.footer}>
          <button type="button" className={`btn btn-ghost ${d.footerStart}`} onClick={onClose}>
            Skip
          </button>
          {index > 0 && (
            <button type="button" className="btn btn-outline" onClick={() => setIndex(index - 1)}>
              Back
            </button>
          )}
          {!last && (
            <button type="button" className="btn btn-primary" autoFocus onClick={() => setIndex(index + 1)}>
              Next
            </button>
          )}
          {last && (
            <button type="button" className="btn btn-primary" autoFocus onClick={noAccounts ? onAddAccount : onClose}>
              {noAccounts ? "Add your first account" : "Done"}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
