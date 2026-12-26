import React, { useContext, useEffect, useState, useRef } from "react";
import { ArrowLeft, Copy, Reply as ReplyIcon, Send } from "lucide-react";
import { GoogleConnection, GmailConnect, openEmail, sendReply } from "./Gmail";
import { Modal } from "./Present";
import "./reply.css";
import "./delivery.css";

export function Reply({
  message,
  close,
  compose,
  reviewRequest,
  version,
  remote,
  returnHome,
}) {
  const connection = useContext(GoogleConnection);
  const [original, load] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [composing, setComposing] = useState(false);
  // Follow Val's revisions until Ben edits or freezes a copy for review.
  const [local, setLocal] = useState(null);
  const [restore, setRestore] = useState(null);
  const blank =
    remote?.blank && remote.at !== restore && version === remote.version;
  const proposed = blank ? "" : message.draft || "";
  const text = local?.text ?? proposed;
  const changed = local && local.base !== proposed;
  const [review, setReview] = useState(false);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const sending = useRef(false);
  const [phase, setPhase] = useState("");
  const started = useRef(0);
  const finish = useRef(null);
  finish.current = returnHome || close;
  const delivery =
    remote && remote.version === version ? remote.delivery : null;
  function begin() {
    sending.current = true;
    started.current = Date.now();
    setStatus("");
    setPhase("sending");
  }
  function unconfirmed() {
    setPhase("");
    setStatus(
      "Send unconfirmed. Check Gmail’s Sent folder before trying again.",
    );
  }
  useEffect(() => {
    if (!delivery || changed || (local && local.text !== proposed)) return;
    if (delivery === "sending") begin();
    if (delivery === "failed") unconfirmed();
    if (delivery === "sent") {
      if (!started.current) begin();
      setPhase("confirmed");
    }
  }, [delivery, remote?.at]);
  useEffect(() => {
    if (!phase) return;
    const delay =
      phase === "sending"
        ? 60000
        : phase === "confirmed"
          ? Math.max(0, 1250 - (Date.now() - started.current))
          : 1650;
    const timer = setTimeout(() => {
      if (phase === "sending") unconfirmed();
      else if (phase === "confirmed") setPhase("departed");
      else finish.current();
    }, delay);
    return () => clearTimeout(timer);
  }, [phase]);
  const editor = useRef(null);
  const previous = useRef(proposed);
  const reviewed = useRef(null);
  const id = message.gmailId || message.id;
  const sender = original?.sender || message.sender;
  const subject = original?.subject || message.subject;
  const body = original?.body || message.body;
  const voiceReview = message.gmailId && proposed === text && proposed.trim();
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setStatus("");
    openEmail(connection.current, id)
      .then((mail) => {
        if (active) load(mail);
      })
      .catch((e) => {
        if (active) setStatus(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, connection, attempt]);

  useEffect(() => {
    if (compose) setComposing(true);
    if (blank && !sending.current && local?.text === local?.base) {
      setLocal(null);
      setReview(false);
    }
  }, [compose]);
  useEffect(() => {
    if (previous.current !== proposed) {
      previous.current = proposed;
      if (proposed) setComposing(true);
    }
  }, [proposed]);
  useEffect(() => {
    // Presentation events and the corresponding Mail snapshot can arrive in either order.
    if (
      !reviewRequest?.at ||
      reviewed.current === reviewRequest.at ||
      reviewRequest.draft !== proposed ||
      !proposed.trim()
    )
      return;
    reviewed.current = reviewRequest.at;
    setComposing(true);
    if (!local || (local.text === proposed && !changed)) {
      setLocal({ text: proposed, base: proposed });
      setReview(true);
      editor.current.scrollTop = 0;
    }
  }, [reviewRequest, proposed, local, changed]);
  useEffect(() => {
    if (!composing || review || local) return;
    const field = editor.current;
    if (field) field.scrollTop = field.scrollHeight;
  }, [composing, review, proposed, local]);

  async function approve() {
    if (
      sending.current ||
      changed ||
      !review ||
      !text.trim() ||
      !original?.recipient
    )
      return;
    begin();
    try {
      const receipt = await sendReply(connection.current, original, text);
      if (!receipt?.id) return unconfirmed();
      setPhase("confirmed");
    } catch (error) {
      if (error.status === 401 || !connection.current.token) {
        setPhase("");
        sending.current = false;
        load(null);
        setStatus("Reconnect Gmail to review this reply again.");
        return;
      }
      unconfirmed();
    }
  }
  return (
    <Modal label="Email" close={close}>
      <div
        className="reply mailDeck"
        data-compose={composing}
        data-phase={phase}
        data-mail-id={id || message.subject}
      >
        <div className="mailSheet mailReader" inert={composing}>
          <div className="mailScroll">
            <div className="mailHeading">
              <span className="mailAvatar" aria-hidden="true">
                {sender[0]}
              </span>
              <div>
                <strong>{sender}</strong>
                {message.sent && (
                  <small>{new Date(message.sent).toLocaleString()}</small>
                )}
              </div>
            </div>
            <h2>{subject}</h2>
            {message.summary && (
              <p className="mailSummary">
                <strong>Val’s note</strong> · {message.summary}
              </p>
            )}
            {body ? (
              <p className="mailBody">{body}</p>
            ) : (
              <p>
                {loading
                  ? "Opening Gmail…"
                  : "Full email unavailable. Ask Val to include the original message text."}
              </p>
            )}
            {original?.images.map((src, i) => (
              <a key={i} download={"attachment-" + i} href={src}>
                <img alt={"Attached image " + (i + 1)} src={src} />
              </a>
            ))}
          </div>
          <div className="mailFooter">
            <div className="replyActions">
              <button
                onClick={() => {
                  setComposing(true);
                  requestAnimationFrame(() =>
                    editor.current?.focus({ preventScroll: true }),
                  );
                }}
              >
                <ReplyIcon />
                {sending.current ? "View reply" : text ? "View draft" : "Reply"}
              </button>
            </div>
          </div>
        </div>

        <div className="mailSheet mailComposer" inert={!composing || !!phase}>
          <div className="mailComposeHead">
            <button className="backToMail" onClick={() => setComposing(false)}>
              <ArrowLeft /> Original email
            </button>
            <strong>To · {original?.recipient || sender}</strong>
            <small>{/^re:/i.test(subject) ? subject : "Re: " + subject}</small>
          </div>
          <textarea
            ref={editor}
            aria-label="Draft reply"
            maxLength={12000}
            placeholder="Start your reply…"
            value={text}
            readOnly={review || sending.current}
            onChange={(e) =>
              setLocal({ text: e.target.value, base: local?.base ?? proposed })
            }
          />
          <div className="mailFooter">
            {status && <small role="status">{status}</small>}
            {!sending.current &&
              (changed ? (
                <div className="replyActions">
                  <small role="status">
                    Val revised the draft. Your text is preserved.
                  </small>
                  <button
                    className="secondary"
                    onClick={() => {
                      setReview(false);
                      setLocal({ text, base: proposed });
                    }}
                  >
                    Keep mine
                  </button>
                  <button
                    onClick={() => {
                      setReview(false);
                      setLocal(null);
                    }}
                  >
                    Use Val’s revision
                  </button>
                </div>
              ) : review ? (
                <div className="replyActions">
                  <small>
                    {original?.recipient
                      ? "Review before sending"
                      : loading
                        ? "Checking Gmail…"
                        : voiceReview
                          ? "Confirm with Val to send through her Gmail connection."
                          : !id
                            ? "This highlight has no Gmail message ID. Ask Val to link the original."
                            : original
                              ? "Gmail could not verify a single reply address."
                              : "Your edits are private to this screen."}
                  </small>
                  <button
                    className="secondary"
                    onClick={() => setReview(false)}
                  >
                    Edit
                  </button>
                  {original?.recipient ? (
                    <button onClick={approve}>
                      <Send />
                      Approve and send
                    </button>
                  ) : (
                    id &&
                    !original &&
                    (!voiceReview || localStorage.getItem("gmail-client")) &&
                    !loading && (
                      <GmailConnect
                        connection={connection}
                        onReady={() => setAttempt((n) => n + 1)}
                      />
                    )
                  )}
                </div>
              ) : (
                <div className="replyActions">
                  <small>
                    {local
                      ? "Your draft"
                      : proposed
                        ? "Draft by Val"
                        : "Draft reply"}
                  </small>
                  {blank && message.draft && !local && (
                    <button
                      className="secondary"
                      onClick={() => setRestore(remote.at)}
                    >
                      Restore draft
                    </button>
                  )}
                  <button
                    className="secondary copyMail"
                    disabled={!text.trim()}
                    onClick={() => navigator.clipboard.writeText(text)}
                  >
                    <Copy />
                    Copy draft
                  </button>
                  <button
                    disabled={!text.trim()}
                    onClick={() => {
                      setLocal({ text, base: proposed });
                      setReview(true);
                      editor.current.scrollTop = 0;
                    }}
                  >
                    Review reply
                  </button>
                </div>
              ))}
          </div>
        </div>
        {phase && (
          <div className="delivery" role="status">
            <div className="airmail" aria-hidden="true">
              <div className="envelope">
                <div className="stationery">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="pocket" />
                <div className="flap" />
              </div>
            </div>
            <strong>{phase === "departed" ? "Sent" : "Sending…"}</strong>
          </div>
        )}
      </div>
    </Modal>
  );
}
