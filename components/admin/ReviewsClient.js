'use client';
import { useState } from 'react';
import { api, act, Badge, Empty, Field, PageHead, fmtDate } from './ui';

export default function ReviewsClient({ reviews: initialReviews, questions: initialQuestions }) {
  const [tab, setTab] = useState('reviews');
  const [reviews, setReviews] = useState(initialReviews);
  const [questions, setQuestions] = useState(initialQuestions);
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState({});

  async function moderate(r, status) {
    const res = await act(setBusy, () => api(`/api/admin/reviews/${r._id}`, { method: 'PATCH', body: { status } }), (x) => x.message);
    if (res?.review) setReviews((s) => s.map((x) => x._id === r._id ? res.review : x));
  }
  async function feature(r, featured) {
    const res = await act(setBusy, () => api(`/api/admin/reviews/${r._id}`, { method: 'PATCH', body: { featured } }), (x) => x.message);
    if (res?.review) setReviews((s) => s.map((x) => x._id === r._id ? res.review : x));
  }
  async function removeReview(r) {
    if (!window.confirm('Delete this review permanently?')) return;
    const res = await act(setBusy, () => api(`/api/admin/reviews/${r._id}`, { method: 'DELETE' }), (x) => x.message);
    if (res) setReviews((s) => s.filter((x) => x._id !== r._id));
  }
  async function answer(q) {
    const text = (answers[q._id] || '').trim();
    if (!text) return;
    const res = await act(setBusy, () => api(`/api/admin/questions/${q._id}`, { method: 'PATCH', body: { answer: text } }), (x) => x.message);
    if (res?.question) setQuestions((s) => s.map((x) => x._id === q._id ? res.question : x));
  }
  async function questionStatus(q, status) {
    const res = await act(setBusy, () => api(`/api/admin/questions/${q._id}`, { method: 'PATCH', body: { status } }), (x) => x.message);
    if (res?.question) setQuestions((s) => s.map((x) => x._id === q._id ? res.question : x));
  }
  async function removeQuestion(q) {
    if (!window.confirm('Delete this question permanently?')) return;
    const res = await act(setBusy, () => api(`/api/admin/questions/${q._id}`, { method: 'DELETE' }), (x) => x.message);
    if (res) setQuestions((s) => s.filter((x) => x._id !== q._id));
  }
  const pendingR = reviews.filter((r) => r.status === 'pending').length;
  const pendingQ = questions.filter((q) => q.status === 'pending').length;

  return (
    <div>
      <PageHead eyebrow="Content" title="Reviews" sub="Moderate what appears on product pages." />
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button type="button" className={`tab ${tab === 'reviews' ? 'active' : ''}`} onClick={() => setTab('reviews')}>Reviews ({reviews.length}{pendingR ? ` · ${pendingR} pending` : ''})</button>
        <button type="button" className={`tab ${tab === 'questions' ? 'active' : ''}`} onClick={() => setTab('questions')}>Questions ({questions.length}{pendingQ ? ` · ${pendingQ} pending` : ''})</button>
      </div>

      {tab === 'reviews' && (
        <div style={{ display: 'grid', gap: 14 }}>
          {!reviews.length && <Empty text="No reviews yet." />}
          {reviews.map((r) => (
            <article key={r._id} className="card">
              <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="gold" aria-label={`${r.rating} stars`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                <strong>{r.title || 'Review'}</strong><Badge value={r.status} />
                {r.verifiedPurchase && <span className="badge badge-green">verified purchase</span>}
                {r.featured && r.status === 'approved' && <span className="badge badge-green">featured testimonial</span>}
                <span className="muted" style={{ fontSize: 13 }}>{r.authorName || 'Customer'} · {r.productSlug || ''} · {fmtDate(r.createdAt)}</span>
              </div>
              <p style={{ margin: '10px 0' }}>{r.body}</p>
              <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                {r.status !== 'approved' && <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={() => moderate(r, 'approved')}>Approve</button>}
                {r.status !== 'rejected' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => moderate(r, 'rejected')}>Reject</button>}
                {r.status === 'approved' && !r.featured && <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={() => feature(r, true)}>★ Feature</button>}
                {r.featured && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => feature(r, false)}>Unfeature</button>}
                {r.status !== 'hidden' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => moderate(r, 'hidden')}>Hide</button>}
                {r.status !== 'pending' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => moderate(r, 'pending')}>Back to pending</button>}
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => removeReview(r)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'questions' && (
        <div style={{ display: 'grid', gap: 14 }}>
          {!questions.length && <Empty text="No product questions yet." />}
          {questions.map((q) => (
            <article key={q._id} className="card">
              <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                <strong>{q.question}</strong><Badge value={q.status} />
                <span className="muted" style={{ fontSize: 13 }}>{q.authorName || 'Customer'} · {q.productSlug || ''} · {fmtDate(q.createdAt)}</span>
              </div>
              {q.answer && <p style={{ margin: '10px 0' }}><span className="gold">AUREVÉ:</span> {q.answer} {q.answeredBy && <span className="muted">— {q.answeredBy}</span>}</p>}
              <Field label={q.answer ? 'Update answer' : 'Write answer'}>
                <textarea className="textarea" rows={2} value={answers[q._id] ?? q.answer ?? ''} onChange={(e) => setAnswers((s) => ({ ...s, [q._id]: e.target.value }))} />
              </Field>
              <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-gold btn-sm" disabled={busy || !(answers[q._id] || '').trim()} onClick={() => answer(q)}>{busy ? 'Publishing…' : 'Publish answer'}</button>
                {q.status !== 'hidden'
                  ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => questionStatus(q, 'hidden')}>Hide</button>
                  : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => questionStatus(q, q.answer ? 'answered' : 'pending')}>Unhide</button>}
                <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => removeQuestion(q)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
