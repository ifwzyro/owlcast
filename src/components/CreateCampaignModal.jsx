import React, { useState } from 'react';
import { X, ChevronDown, Plus, Trash2, HelpCircle, Mail, ArrowRight, ArrowLeft, RefreshCw, Eye, User, Hash, Clock } from 'lucide-react';
import { api } from '../api.js';

function expandSpintaxPreview(input) {
  let out = input || '';
  for (let pass = 0; pass < 8; pass++) {
    const next = out.replace(/\{([^{}]+)\}/g, (match, inner) => {
      if (!inner.includes('|')) return match;
      const opts = inner.split('|');
      return opts[Math.floor(Math.random() * opts.length)];
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

function renderInlineDiscord(text, keyPrefix) {
  const tokenRe = /(<a?:[a-zA-Z0-9_]+:\d+>|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|`[^`]+`)/g;
  const parts = String(text || '').split(tokenRe);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (!part) return null;
    const emojiMatch = part.match(/^<(a)?:([a-zA-Z0-9_]+):(\d+)>$/);
    if (emojiMatch) {
      const isAnim = Boolean(emojiMatch[1]);
      const name = emojiMatch[2];
      const id = emojiMatch[3];
      return (
        <img
          key={key}
          src={`https://cdn.discordapp.com/emojis/${id}.${isAnim ? 'gif' : 'png'}?size=48`}
          alt={`:${name}:`}
          title={`:${name}:`}
          style={{ width: 20, height: 20, verticalAlign: 'text-bottom', display: 'inline-block', margin: '0 1px' }}
        />
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key} style={{ color: '#ffffff', fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return <span key={key} style={{ textDecoration: 'underline' }}>{part.slice(2, -2)}</span>;
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
      return <span key={key} style={{ textDecoration: 'line-through', opacity: 0.7 }}>{part.slice(2, -2)}</span>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="mono"
          style={{
            background: '#1a1a1e',
            padding: '1px 5px',
            borderRadius: 4,
            fontSize: 12.5,
            color: '#e4e4e7',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function renderDiscordMessage(rawText) {
  const blocks = String(rawText || '').split(/(```[\s\S]*?```)/g);
  return blocks.map((block, bIdx) => {
    if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
      const code = block.slice(3, -3).replace(/^[a-z]+\n/i, '');
      return (
        <pre
          key={`b-${bIdx}`}
          className="mono"
          style={{
            background: '#1a1a1e',
            border: '1px solid #303038',
            borderRadius: 6,
            padding: '8px 10px',
            margin: '6px 0',
            fontSize: 12.5,
            color: '#e4e4e7',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {code}
        </pre>
      );
    }
    return block.split('\n').map((line, lIdx) => {
      const key = `b-${bIdx}-l-${lIdx}`;
      if (line.startsWith('> ')) {
        return (
          <div
            key={key}
            style={{
              borderLeft: '3px solid #4e5058',
              paddingLeft: 9,
              margin: '2px 0',
              color: '#dcddde',
            }}
          >
            {renderInlineDiscord(line.slice(2), key)}
          </div>
        );
      }
      return (
        <div key={key} style={{ minHeight: line === '' ? 10 : undefined }}>
          {renderInlineDiscord(line, key)}
        </div>
      );
    });
  });
}

export function CreateCampaignModal({
  accounts,
  initialCampaign = null,
  onClose,
  onCreated,
}) {
  const isEdit = Boolean(initialCampaign);

  const [name, setName] = useState(initialCampaign?.name || '');
  const [accountId, setAccountId] = useState(() => {
    const initId = initialCampaign?.accountId;
    if (initId && accounts.some((a) => a.id === initId)) return initId;
    return accounts[0]?.id || '';
  });
  const [contentMode, setContentMode] = useState(initialCampaign?.contentMode || 'rotation');
  const [messages, setMessages] = useState(
    initialCampaign?.messages?.length ? initialCampaign.messages : ['']
  );
  const [delayValue, setDelayValue] = useState(initialCampaign?.delayValue ?? 1);
  const [delayUnit, setDelayUnit] = useState(initialCampaign?.delayUnit || 'minutes');
  const [dailyWindowEnabled, setDailyWindowEnabled] = useState(
    Boolean(initialCampaign?.dailyWindowEnabled)
  );
  const [windowStart, setWindowStart] = useState(initialCampaign?.windowStart || '09:00');
  const [windowEnd, setWindowEnd] = useState(initialCampaign?.windowEnd || '22:00');
  const [channelsText, setChannelsText] = useState(
    initialCampaign?.targetChannels?.join('\n') || ''
  );
  const [dmWebhookUrl, setDmWebhookUrl] = useState(initialCampaign?.dmWebhookUrl || '');
  const [showWebhookHelp, setShowWebhookHelp] = useState(false);

  const [showChannelHelp, setShowChannelHelp] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [jitterPercent, setJitterPercent] = useState(initialCampaign?.jitterPercent ?? 20);
  const [typingSimulation, setTypingSimulation] = useState(
    initialCampaign ? Boolean(initialCampaign.typingSimulation) : true
  );
  const [autoPauseOnError, setAutoPauseOnError] = useState(
    initialCampaign ? Boolean(initialCampaign.autoPauseOnError) : true
  );

  const [step, setStep] = useState(1); // 1 = configure, 2 = Discord preview
  const [previewIdx, setPreviewIdx] = useState(0);
  const [spintaxSeed, setSpintaxSeed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const parsedChannels = channelsText
    .split(/\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  function updateMessage(idx, val) {
    setMessages((prev) => prev.map((m, i) => (i === idx ? val.slice(0, 2000) : m)));
  }

  function addMessageSlot() {
    if (messages.length < 10) {
      setMessages((prev) => [...prev, '']);
    }
  }

  function removeMessageSlot(idx) {
    if (messages.length > 1) {
      setMessages((prev) => prev.filter((_, i) => i !== idx));
    }
  }

  function handleNextStep(e) {
    e.preventDefault();
    setError('');
    const nonEmptyMsgs = messages.filter((m) => m.trim());
    if (!name.trim()) {
      setError('Campaign name is required.');
      return;
    }
    if (!accountId) {
      setError('Please select a Discord account.');
      return;
    }
    if (nonEmptyMsgs.length === 0) {
      setError('At least one message is required.');
      return;
    }
    if (parsedChannels.length === 0) {
      setError('At least one target channel ID is required.');
      return;
    }
    setPreviewIdx(0);
    setSpintaxSeed((s) => s + 1);
    setStep(2);
  }

  async function handleFinalSubmit() {
    setError('');
    setLoading(true);
    const payload = {
      name,
      accountId,
      deliveryMode: 'message',
      contentMode,
      messages,
      delayValue: Number(delayValue) || 1,
      delayUnit,
      jitterPercent,
      typingSimulation,
      autoPauseOnError,
      dailyWindowEnabled,
      windowStart,
      windowEnd,
      targetChannels: parsedChannels,
      dmWebhookUrl: dmWebhookUrl.trim(),
      startImmediately: true,
    };
    try {
      const data = isEdit
        ? await api.editCampaign(initialCampaign.id, payload)
        : await api.createCampaign(payload);
      onCreated(data.campaign);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const selectedAccount = accounts.find((a) => a.id === accountId) || accounts[0] || null;
  const nonEmptyMessages = messages.filter((m) => m.trim());
  const previewRaw = nonEmptyMessages[previewIdx % Math.max(1, nonEmptyMessages.length)] || '';
  const previewRendered = React.useMemo(
    () => expandSpintaxPreview(previewRaw),
    [previewRaw, spintaxSeed]
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="pill-tag" style={{ marginBottom: 6 }}>
              {step === 1 ? 'Step 1 of 2 · Configure' : 'Step 2 of 2 · Discord Preview'}
            </div>
            <h2 className="modal-title">
              {step === 2 ? 'Preview Your Message' : isEdit ? 'Edit Campaign' : 'Create Campaign'}
            </h2>
            <p className="modal-desc">
              {step === 2
                ? 'This is how your message will appear inside Discord before starting.'
                : 'Configure when and what this campaign will send.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {step === 2 ? (
          <div className="anim-fade-up" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <Eye size={14} color="#60a5fa" />
                Discord Native Preview (#242429)
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {nonEmptyMessages.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPreviewIdx((i) => (i + 1) % nonEmptyMessages.length)}
                  >
                    Variation {(previewIdx % nonEmptyMessages.length) + 1}/{nonEmptyMessages.length}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSpintaxSeed((s) => s + 1)}
                >
                  <RefreshCw size={12} />
                  Shuffle Preview
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="stat-chip">
                <User size={12} color="#60a5fa" />
                <span>@{selectedAccount?.username || '—'}</span>
              </span>
              <span className="stat-chip">
                <Hash size={12} color="#a5b4fc" />
                <span>{parsedChannels.length}</span>
              </span>
              <span className="stat-chip">
                <Clock size={12} color="#fbbf24" />
                <span>
                  {delayValue} {Number(delayValue) === 1 ? delayUnit.replace(/s$/, '') : delayUnit} (±{jitterPercent}%)
                </span>
              </span>
              {dmWebhookUrl.trim() && (
                <span className="stat-chip" style={{ borderColor: '#4A83FF', color: '#a5b4fc' }}>
                  <Mail size={12} />
                  <span>DM Logging</span>
                </span>
              )}
            </div>

            {/* Discord Native Chat Bubble (#242429) */}
            <div
              style={{
                background: '#242429',
                border: '1px solid #32333b',
                borderRadius: 12,
                padding: '16px 18px',
                display: 'flex',
                gap: 14,
                alignItems: 'flex-start',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
              }}
            >
              {selectedAccount?.avatarUrl ? (
                <img
                  src={selectedAccount.avatarUrl}
                  alt={selectedAccount.username}
                  style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: '#5865F2',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {(selectedAccount?.username || 'D')[0].toUpperCase()}
                </div>
              )}

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 600, fontSize: 15, color: '#f2f3f5' }}>
                    {selectedAccount?.globalName || selectedAccount?.username || 'Discord Account'}
                  </span>
                  <span style={{ fontSize: 11.5, color: '#949ba4' }}>
                    Today at {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.45,
                    color: '#dbdee1',
                    wordBreak: 'break-word',
                  }}
                >
                  {renderDiscordMessage(previewRendered)}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setStep(1)} disabled={loading}>
                <ArrowLeft size={14} />
                Back
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={loading || accounts.length === 0}
                onClick={handleFinalSubmit}
              >
                {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Campaign'}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleNextStep}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Campaign Name</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Ad Campaign"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Discord Account</label>
              <select
                className="select"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
              >
                {accounts.length === 0 ? (
                  <option value="">None (add an account first)</option>
                ) : (
                  accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.globalName || acc.username} (@{acc.username})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="form-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <label className="form-label">Message Content</label>
              <div className="segmented" style={{ width: 180 }}>
                <button
                  type="button"
                  className={`segmented-btn ${contentMode === 'rotation' ? 'active' : ''}`}
                  onClick={() => setContentMode('rotation')}
                >
                  Rotation
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${contentMode === 'sequence' ? 'active' : ''}`}
                  onClick={() => setContentMode('sequence')}
                >
                  Sequence
                </button>
              </div>
            </div>

            {messages.map((msg, idx) => (
              <div key={idx} style={{ marginTop: 8 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Message {idx + 1}
                  </span>
                  {messages.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => removeMessageSlot(idx)}
                      style={{ padding: '2px 7px' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <textarea
                  className="textarea"
                  placeholder="Message content"
                  value={msg}
                  onChange={(e) => updateMessage(idx, e.target.value)}
                  required={idx === 0}
                />
                <div
                  style={{
                    textAlign: 'right',
                    fontSize: 11.5,
                    color: 'var(--text-muted)',
                    marginTop: 4,
                  }}
                >
                  {msg.length} / 2000
                </div>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={addMessageSlot}
              style={{ alignSelf: 'flex-start', marginTop: 6 }}
            >
              <Plus size={13} />
              Add Message Variation
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Delay between runs</label>
            <div className="form-row">
              <input
                type="number"
                min={delayUnit === 'seconds' ? 10 : 1}
                className="input"
                value={delayValue}
                onChange={(e) => setDelayValue(e.target.value)}
              />
              <select
                className="select"
                value={delayUnit}
                onChange={(e) => setDelayUnit(e.target.value)}
              >
                <option value="seconds">Seconds</option>
                <option value="minutes">Minutes</option>
                <option value="hours">Hours</option>
              </select>
            </div>
            {delayUnit === 'seconds' && Number(delayValue) < 30 && (
              <div
                style={{
                  marginTop: 6,
                  padding: '8px 10px',
                  borderRadius: 7,
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#fca5a5',
                  fontSize: 12,
                  lineHeight: 1.45,
                }}
              >
                <strong>High Risk (Under 30s):</strong> Sending faster than every 30 seconds can
                get your Discord account flagged, locked, or banned. Running at this speed is
                entirely your own choice and responsibility.
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <span className="form-label">Daily send window</span>
            <label className="switch">
              <input
                type="checkbox"
                checked={dailyWindowEnabled}
                onChange={(e) => setDailyWindowEnabled(e.target.checked)}
              />
              <span className="slider" />
            </label>
          </div>

          {dailyWindowEnabled && (
            <div className="form-row" style={{ marginBottom: 14 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Start Time</label>
                <input
                  type="time"
                  className="input"
                  value={windowStart}
                  onChange={(e) => setWindowStart(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">End Time</label>
                <input
                  type="time"
                  className="input"
                  value={windowEnd}
                  onChange={(e) => setWindowEnd(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label className="form-label">Target Channels</label>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {parsedChannels.length}/10
              </span>
            </div>
            <textarea
              className="textarea mono"
              placeholder="Paste channel IDs (one per line)..."
              value={channelsText}
              onChange={(e) => setChannelsText(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <label className="form-label">DM Logging — Discord Webhook URL (optional)</label>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22, borderRadius: '999px' }}
                onClick={() => setShowWebhookHelp(true)}
                title="How to create a Discord Webhook URL"
                aria-label="How to create a Discord Webhook URL"
              >
                <HelpCircle size={13} />
              </button>
            </div>
            <input
              type="url"
              className="input mono"
              placeholder="https://discord.com/api/webhooks/... (leave empty to skip)"
              value={dmWebhookUrl}
              onChange={(e) => setDmWebhookUrl(e.target.value)}
            />
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Forwards all DMs &amp; direct @user pings in servers (ignores @here / @everyone) to
              your webhook.
            </span>
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setShowChannelHelp(!showChannelHelp)}
            >
              <span>How do I get channel IDs?</span>
              <ChevronDown
                size={16}
                className={`accordion-chevron ${showChannelHelp ? 'open' : ''}`}
              />
            </button>
            <div className={`accordion-collapse ${showChannelHelp ? 'open' : ''}`}>
              <div className="accordion-collapse-inner">
                <div className="accordion-body">
                  In Discord: User Settings → Advanced → enable <strong>Developer Mode</strong>. Then
                  right-click any channel and select <strong>Copy Channel ID</strong>.
                </div>
              </div>
            </div>
          </div>

          <div className="accordion">
            <button
              type="button"
              className="accordion-trigger"
              onClick={() => setShowAdvanced(!showAdvanced)}
            >
              <span>Advanced Settings (Account Safety)</span>
              <ChevronDown
                size={16}
                className={`accordion-chevron ${showAdvanced ? 'open' : ''}`}
              />
            </button>
            <div className={`accordion-collapse ${showAdvanced ? 'open' : ''}`}>
              <div className="accordion-collapse-inner">
                <div
                  className="accordion-body"
                  style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: '#111111',
                      border: '1px solid #262626',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 8,
                      }}
                    >
                      <span className="form-label" style={{ fontSize: 12.5 }}>
                        Random Interval Jitter
                      </span>
                      <span className="stat-chip mono" style={{ padding: '2px 8px', fontSize: 11.5 }}>
                        ±{jitterPercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      className="owl-range"
                      value={jitterPercent}
                      style={{
                        background: `linear-gradient(90deg, #3b82f6 ${jitterPercent * 2}%, #23232d ${jitterPercent * 2}%)`,
                      }}
                      onChange={(e) => setJitterPercent(Number(e.target.value))}
                    />
                    <span style={{ display: 'block', marginTop: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Randomizes delay so sends never look robotic.
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '9px 12px',
                      borderRadius: 8,
                      background: '#111111',
                      border: '1px solid #262626',
                    }}
                  >
                    <span style={{ color: '#e4e4e7', fontSize: 12.5 }}>
                      Simulate typing indicator before sending
                    </span>
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={typingSimulation}
                        onChange={(e) => setTypingSimulation(e.target.checked)}
                      />
                      <span className="slider" />
                    </label>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '9px 12px',
                      borderRadius: 8,
                      background: '#111111',
                      border: '1px solid #262626',
                    }}
                  >
                    <span style={{ color: '#e4e4e7', fontSize: 12.5 }}>
                      Auto-pause on 401 / captcha challenge
                    </span>
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={autoPauseOnError}
                        onChange={(e) => setAutoPauseOnError(e.target.checked)}
                      />
                      <span className="slider" />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || accounts.length === 0}
            >
              Next: Preview
              <ArrowRight size={14} />
            </button>
          </div>
        </form>
        )}

        {showWebhookHelp && (
          <div className="modal-backdrop" onClick={() => setShowWebhookHelp(false)}>
            <div
              className="modal-panel anim-fade-up"
              style={{
                maxWidth: 460,
                border: '1px solid rgba(99, 102, 241, 0.32)',
                background: 'linear-gradient(180deg, #171722 0%, #111115 100%)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header" style={{ marginBottom: 14 }}>
                <div>
                  <div className="pill-tag" style={{ marginBottom: 8 }}>
                    <Mail size={12} />
                    DM Logging Guide
                  </div>
                  <h3 className="modal-title">How to Create a Discord Webhook</h3>
                  <p className="modal-desc">Takes 15 seconds in any server you own.</p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowWebhookHelp(false)}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {[
                  {
                    n: '1',
                    title: 'Pick a Log Channel',
                    desc: 'Open your Discord server (or create a private server for your logs).',
                  },
                  {
                    n: '2',
                    title: 'Open Channel Integrations',
                    desc: (
                      <>
                        Right-click the channel → <span className="stat-chip mono" style={{ padding: '1px 6px', fontSize: 11.5 }}>Edit Channel</span> → <span className="stat-chip mono" style={{ padding: '1px 6px', fontSize: 11.5 }}>Integrations</span>
                      </>
                    ),
                  },
                  {
                    n: '3',
                    title: 'Create a Webhook',
                    desc: (
                      <>
                        Click <span className="stat-chip mono" style={{ padding: '1px 6px', fontSize: 11.5 }}>Webhooks</span> → <span className="stat-chip mono" style={{ padding: '1px 6px', fontSize: 11.5 }}>New Webhook</span>
                      </>
                    ),
                  },
                  {
                    n: '4',
                    title: 'Copy & Paste URL',
                    desc: (
                      <>
                        Click <span className="stat-chip mono" style={{ padding: '1px 6px', fontSize: 11.5 }}>Copy Webhook URL</span> and paste it into the DM Logging field.
                      </>
                    ),
                  },
                ].map((step) => (
                  <div
                    key={step.n}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 12,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#111111',
                      border: '1px solid #22222b',
                    }}
                  >
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        background: 'rgba(59, 130, 246, 0.16)',
                        border: '1px solid #4A83FF',
                        color: '#60a5fa',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 1,
                      }}
                    >
                      {step.n}
                    </span>
                    <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                      <div style={{ fontWeight: 600, color: '#f4f4f5', marginBottom: 2 }}>
                        {step.title}
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>{step.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div
                className="mono"
                style={{
                  marginTop: 12,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: '#111111',
                  border: '1px dashed #2a2a36',
                  fontSize: 11.5,
                  color: '#93c5fd',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                Example: https://discord.com/api/webhooks/123456.../abcdef...
              </div>

              <div className="modal-footer" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => setShowWebhookHelp(false)}
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
