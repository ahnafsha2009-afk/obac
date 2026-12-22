import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import type { NafPublicTicket } from '../types/naf';
import { NafTicketCard } from '../components/NafTicketCard';

interface NafTicketPageProps {
  onBack: () => void;
}

export function NafTicketPage({ onBack }: NafTicketPageProps) {
  const [ticket, setTicket] = useState<NafPublicTicket | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const hash = window.location.hash;
    const qIdx = hash.indexOf('?');
    const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '');
    const id = params.get('id') || '';
    const code = params.get('code') || '';
    if (!id || !code) {
      setError('Invalid ticket link. Please open the full link from your verification email.');
      setLoading(false);
      return;
    }

    fetch(`/api/naf/ticket/${encodeURIComponent(id)}?code=${encodeURIComponent(code)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Ticket could not be verified.');
        setTicket(json.ticket);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Ticket lookup failed.');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div
      className="min-h-screen px-4 pt-28 pb-20 sm:px-6 lg:px-8"
      style={{
        background: 'linear-gradient(180deg, #2E0020 0%, #4A0024 55%, #2E0020 100%)',
      }}
    >
      <div className="mx-auto max-w-4xl">
        <button
          type="button"
          onClick={onBack}
          className="naf-no-print mb-6 inline-flex min-h-[42px] items-center gap-2 text-xs font-semibold text-[#F5C563] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Upcoming NAF</span>
        </button>

        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-[#F5C563]/30 bg-black/30 py-20 text-[#F5DCE4]">
            <Loader2 className="h-8 w-8 animate-spin text-[#F5C563]" />
            <p className="mt-3 text-sm">Verifying your official pass...</p>
          </div>
        ) : error || !ticket ? (
          <div className="rounded-3xl border border-red-400/50 bg-red-950/60 p-8 text-center text-red-100">
            <AlertCircle className="mx-auto h-10 w-10 text-red-300" />
            <h1 className="mt-3 font-display text-xl font-bold">Ticket Unavailable</h1>
            <p className="mt-2 text-sm">{error || 'Invalid ticket.'}</p>
          </div>
        ) : (
          <NafTicketCard ticket={ticket} />
        )}
      </div>
    </div>
  );
}
