'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, EyeOff, LayoutDashboard, Swords } from 'lucide-react';
import {
  PROPOSAL_META,
  PreviewView,
  ProposalId,
} from '@/components/design-lab/sampleData';
import { Proposal1Editorial } from '@/components/design-lab/Proposal1Editorial';
import { Proposal2Tactile } from '@/components/design-lab/Proposal2Tactile';
import { Proposal3Obsidian } from '@/components/design-lab/Proposal3Obsidian';
import { Proposal4Botanical } from '@/components/design-lab/Proposal4Botanical';
import { Proposal5SwissLab } from '@/components/design-lab/Proposal5SwissLab';

function parseProposalId(raw: string | null): ProposalId {
  const num = Number(raw);
  if (num >= 1 && num <= 5) return num as ProposalId;
  return 1;
}

function parsePreviewView(raw: string | null): PreviewView {
  return raw === 'arena' ? 'arena' : 'dashboard';
}

function DesignLabContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [proposal, setProposal] = useState<ProposalId>(() =>
    parseProposalId(searchParams.get('proposal'))
  );
  const [view, setView] = useState<PreviewView>(() =>
    parsePreviewView(searchParams.get('view'))
  );
  const [dockHidden, setDockHidden] = useState(
    searchParams.get('chrome') === '0'
  );

  useEffect(() => {
    setProposal(parseProposalId(searchParams.get('proposal')));
    setView(parsePreviewView(searchParams.get('view')));
    setDockHidden(searchParams.get('chrome') === '0');
  }, [searchParams]);

  const updateRoute = (nextProposal: ProposalId, nextView: PreviewView) => {
    setProposal(nextProposal);
    setView(nextView);
    router.replace(`/design-lab?proposal=${nextProposal}&view=${nextView}`, {
      scroll: false,
    });
  };

  const activeMeta =
    PROPOSAL_META.find((p) => p.id === proposal) ?? PROPOSAL_META[0];

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {proposal === 1 && (
        <Proposal1Editorial
          view={view}
          onChangeView={(nextView) => updateRoute(proposal, nextView)}
        />
      )}
      {proposal === 2 && (
        <Proposal2Tactile
          view={view}
          onChangeView={(nextView) => updateRoute(proposal, nextView)}
        />
      )}
      {proposal === 3 && (
        <Proposal3Obsidian
          view={view}
          onChangeView={(nextView) => updateRoute(proposal, nextView)}
        />
      )}
      {proposal === 4 && (
        <Proposal4Botanical
          view={view}
          onChangeView={(nextView) => updateRoute(proposal, nextView)}
        />
      )}
      {proposal === 5 && (
        <Proposal5SwissLab
          view={view}
          onChangeView={(nextView) => updateRoute(proposal, nextView)}
        />
      )}

      {/* Floating Compact Proposal Switcher Dock (Hidden when ?chrome=0 or toggled) */}
      {dockHidden ? (
        searchParams.get('chrome') !== '0' ? (
          <button
            type="button"
            onClick={() => setDockHidden(false)}
            className="fixed bottom-4 right-4 z-50 rounded-full border border-zinc-700 bg-zinc-900/90 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur"
          >
            Hiện thanh chọn PA ({proposal}/5)
          </button>
        ) : null
      ) : (
        <aside
          aria-label="Chọn phương án giao diện"
          className="fixed inset-x-2 bottom-2 z-50 mx-auto max-w-5xl rounded-2xl border border-zinc-700/90 bg-zinc-950/95 p-2.5 text-white shadow-2xl backdrop-blur-md sm:inset-x-4 sm:bottom-4 sm:p-3"
        >
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Top row: Proposal Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {PROPOSAL_META.map((item) => {
                const isActive = item.id === proposal;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateRoute(item.id, view)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition ${
                      isActive
                        ? 'bg-white text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Bottom/Right row: View Toggle + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-zinc-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => updateRoute(proposal, 'dashboard')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                    view === 'dashboard'
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => updateRoute(proposal, 'arena')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                    view === 'arena'
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Swords className="h-3.5 w-3.5" />
                  Đấu trường
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDockHidden(true)}
                  title="Ẩn thanh điều khiển"
                  className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-white"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Bản hiện tại
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-2 hidden items-center justify-between border-t border-zinc-800/80 pt-1.5 text-[11px] text-zinc-400 sm:flex">
            <span>
              <strong className="text-zinc-200">{activeMeta.title}</strong> —{' '}
              {activeMeta.tagline}
            </span>
            <span className="font-mono text-zinc-500">
              Cảm hứng: {activeMeta.inspiration}
            </span>
          </div>
        </aside>
      )}
    </div>
  );
}

export default function DesignLabPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
          Đang tải phòng xem thử 5 phương án giao diện...
        </div>
      }
    >
      <DesignLabContent />
    </Suspense>
  );
}
