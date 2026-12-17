'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, Volume2 } from 'lucide-react';
import { soundEngine } from '@/lib/audio/soundEngine';

const AcademicMarkdown = dynamic(
  () =>
    import('@/components/academic/AcademicMarkdown').then(
      (m) => m.AcademicMarkdown
    ),
  { ssr: false }
);

const STRESS_TEST_VALID_LATEX = `${String.raw`
Biểu thức inline: $E_n = \frac{n^2 \pi^2 \hbar^2}{2 m L^2}$ với $n \in \mathbb{N}^*$.

$$J(r,\theta,\varphi) = \det \begin{pmatrix} \sin\varphi\cos\theta & r\cos\varphi\cos\theta & -r\sin\varphi\sin\theta \\ \sin\varphi\sin\theta & r\cos\varphi\sin\theta & r\sin\varphi\cos\theta \\ \cos\varphi & -r\sin\varphi & 0 \end{pmatrix} = r^2\sin\varphi$$

$$\oint_{\partial S} \vec{B}\cdot\mathrm{d}\vec{l} = \iint_S \left(\nabla \times \vec{B}\right)\cdot\mathrm{d}\vec{A} = \mu_0 I_{\text{enc}} + \mu_0\varepsilon_0 \frac{\mathrm{d}}{\mathrm{d}t}\iint_S \vec{E}\cdot\mathrm{d}\vec{A}$$

| Đại lượng | Ký hiệu | Đơn vị SI |
| :--- | :---: | :---: |
| Từ thông | $\Phi_B$ | $\text{Wb}$ |
| Suất điện động | $\mathcal{E}$ | $\text{V}$ |
`}

\`\`\`ts
const maxEmf = N * B0 * A * omega * Math.cos(theta); // Volt (SI)
\`\`\``;

const STRESS_TEST_BROKEN_LATEX = String.raw`$$\oint_C \frac{1}{x+1 \mathrm{d}x$$`;

export function DiagnosticsTab() {
  const [customBrokenLatex, setCustomBrokenLatex] = useState(
    STRESS_TEST_BROKEN_LATEX
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FFFDF7] p-4">
        <div className="mb-2 text-xs font-black text-[#18181B]">
          Kiểm định KaTeX (Ma trận Jacobian, Tích phân Maxwell, Bảng &amp; Code)
        </div>
        <AcademicMarkdown content={STRESS_TEST_VALID_LATEX} />
      </div>

      <div className="rounded-2xl border-2 border-[#18181B] bg-[#FEF9C3] p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#92400E]">
          <AlertTriangle className="h-4 w-4" />
          Thử nghiệm LaTeX thiếu ngoặc {'}'} (MathErrorBoundary)
        </div>
        <textarea
          value={customBrokenLatex}
          onChange={(e) => setCustomBrokenLatex(e.target.value)}
          rows={2}
          className="mb-2 w-full rounded-xl border-2 border-[#18181B] bg-white px-3 py-2 font-mono text-xs text-[#18181B]"
        />
        <AcademicMarkdown content={customBrokenLatex} />
      </div>

      <div className="rounded-2xl border-2 border-[#18181B] bg-white p-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-black text-[#18181B]">
          <Volume2 className="h-4 w-4 text-[#2563EB]" />
          Kiểm tra âm thanh tổng hợp (Web Audio API 100% offline)
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => soundEngine.playCorrect(5)}
            className="rounded-xl border-2 border-[#18181B] bg-[#10B981] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            Combo x5
          </button>
          <button
            type="button"
            onClick={() => soundEngine.playBossHit(true)}
            className="rounded-xl border-2 border-[#18181B] bg-[#2563EB] px-3 py-2 text-xs font-black text-white shadow-tactile-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            Boss Crit
          </button>
          <button
            type="button"
            onClick={() => soundEngine.playWrong()}
            className="rounded-xl border-2 border-[#18181B] bg-[#FFE4E6] px-3 py-2 text-xs font-black text-[#BE123C] shadow-tactile-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            Báo sai
          </button>
          <button
            type="button"
            onClick={() => soundEngine.playNewRecord()}
            className="rounded-xl border-2 border-[#18181B] bg-[#FFBE0B] px-3 py-2 text-xs font-black text-[#18181B] shadow-tactile-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
          >
            Kỷ lục mới
          </button>
        </div>
      </div>
    </div>
  );
}
