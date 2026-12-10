export type ProposalId = 1 | 2 | 3 | 4 | 5;
export type PreviewView = 'dashboard' | 'arena';

export interface ProposalMeta {
  id: ProposalId;
  shortLabel: string;
  title: string;
  tagline: string;
  inspiration: string;
  mode: 'light' | 'dark';
  swatches: string[];
}

export const PROPOSAL_META: ProposalMeta[] = [
  {
    id: 1,
    shortLabel: 'PA 1 · Editorial',
    title: 'Editorial Paper & Ink',
    tagline: 'Giấy học thuật ấm mắt, chữ Serif tinh tế, chuẩn sách MIT Press & Craft',
    inspiration: 'Craft · GoodNotes · MIT Press',
    mode: 'light',
    swatches: ['#F8F6F1', '#FFFFFF', '#18181B', '#C2410C', '#15803D'],
  },
  {
    id: 2,
    shortLabel: 'PA 2 · Tactile Pop',
    title: 'Tactile Study Desk',
    tagline: 'Nút bấm nổi khối 3D sống động, viền nét cứng vui mắt như Duolingo',
    inspiration: 'Duolingo · Brilliant · Neo-Brutalist Clean',
    mode: 'light',
    swatches: ['#FFFDF7', '#18181B', '#2563EB', '#F43F5E', '#10B981'],
  },
  {
    id: 3,
    shortLabel: 'PA 3 · Obsidian Pro',
    title: 'Obsidian Focus Studio',
    tagline: 'Dark-mode trung tính không tím neon, sidebar trái tinh gọn như Linear',
    inspiration: 'Linear · Raycast · Brilliant Dark',
    mode: 'dark',
    swatches: ['#0B0C0F', '#14171F', '#F4F4F5', '#3B82F6', '#10B981'],
  },
  {
    id: 4,
    shortLabel: 'PA 4 · Botanical',
    title: 'Botanical Study Room',
    tagline: 'Xanh Matcha dịu nhẹ, tích hợp bàn học Pomodoro chống kiệt sức',
    inspiration: 'Notion · RemNote · StudyWithMe',
    mode: 'light',
    swatches: ['#F2F5EE', '#FAFBF8', '#1D4D3B', '#B97A1B', '#BC4749'],
  },
  {
    id: 5,
    shortLabel: 'PA 5 · Swiss Lab',
    title: 'Swiss Exam Lab',
    tagline: 'Lưới kỹ thuật Thụy Sĩ sắc nét, thông số monospace, cảm hứng phần cứng',
    inspiration: 'Swiss Grid · Teenage Engineering',
    mode: 'light',
    swatches: ['#F0F1F4', '#FFFFFF', '#111111', '#FF4F00', '#0052FF'],
  },
];

export const EXAM_META = {
  courseName: 'Vật Lý Đại Cương 2 & Giải Tích II',
  documentName: 'Giao_trinh_VatLy2.pdf',
  daysUntilExam: 6,
  examDateLabel: '16/12/2026',
  readinessPct: 74,
  streakDays: 7,
  xpTotal: 2450,
  totalQuestions: 84,
  activeMistakes: 4,
  pomodoroCompleted: 5,
};

export interface ChapterSample {
  id: string;
  code: string;
  title: string;
  focusTag: 'Cốt lõi' | 'Hay ra thi' | 'Bẫy dễ sai';
  masteryPct: number;
  questionCount: number;
  avgSeconds: number;
  status: 'strong' | 'medium' | 'weak';
}

export const CHAPTERS_SAMPLE: ChapterSample[] = [
  {
    id: 'ch1',
    code: 'CH.01',
    title: 'Trường Tĩnh Điện & Định Luật Gauss',
    focusTag: 'Cốt lõi',
    masteryPct: 88,
    questionCount: 24,
    avgSeconds: 18,
    status: 'strong',
  },
  {
    id: 'ch2',
    code: 'CH.02',
    title: 'Cảm Ứng Điện Từ & Định Luật Faraday–Lenz',
    focusTag: 'Bẫy dễ sai',
    masteryPct: 44,
    questionCount: 22,
    avgSeconds: 47,
    status: 'weak',
  },
  {
    id: 'ch3',
    code: 'CH.03',
    title: 'Hệ Phương Trình Maxwell & Sóng Điện Từ',
    focusTag: 'Hay ra thi',
    masteryPct: 65,
    questionCount: 18,
    avgSeconds: 31,
    status: 'medium',
  },
  {
    id: 'ch4',
    code: 'CH.04',
    title: 'Tích Phân Đường, Mặt & Định Lý Stokes',
    focusTag: 'Hay ra thi',
    masteryPct: 81,
    questionCount: 20,
    avgSeconds: 24,
    status: 'strong',
  },
];

export interface SampleOption {
  id: 'A' | 'B' | 'C' | 'D';
  latex: string;
  trapDiagnosis?: string;
}

export const SAMPLE_QUESTION = {
  index: 4,
  total: 10,
  chapterCode: 'CH.02',
  chapterTitle: 'Cảm Ứng Điện Từ',
  difficultyLabel: 'Mức 3 · Bẫy đề thi',
  sourcePage: 42,
  sourceFile: 'Giao_trinh_VatLy2.pdf',
  sourceSection: '§2.3 Định luật Faraday–Lenz',
  combo: 3,
  multiplier: '2x',
  timeLeftSec: 42,
  stemMarkdown: String.raw`Một khung dây dẫn phẳng gồm $N = 120$ vòng, diện tích mỗi vòng $S = 2{,}0 \times 10^{-3}\text{ m}^2$, đặt vuông góc với các đường sức từ đều $\vec{B}$. Trong khoảng thời gian $\Delta t = 0{,}15\text{ s}$, cảm ứng từ tăng đều từ $B_1 = 0{,}20\text{ T}$ lên $B_2 = 0{,}50\text{ T}$ (theo chiều dương pháp tuyến $\vec{n}$).

Tính **suất điện động cảm ứng** $\mathcal{E}_c$ xuất hiện trong khung dây theo quy ước dấu chuẩn của định luật Faraday–Lenz:`,
  hint: 'Để ý chiều biến thiên $\\Delta B = B_2 - B_1 > 0$ và dấu trừ đặc trưng của định luật Lenz trong $\\mathcal{E}_c = -N \\dfrac{\\Delta \\Phi_B}{\\Delta t}$.',
  correctId: 'B' as const,
  options: [
    {
      id: 'A' as const,
      latex: String.raw`$\mathcal{E}_c = +0{,}48\text{ V}$`,
      trapDiagnosis:
        'Bạn tính đúng độ lớn $|\\mathcal{E}_c| = 0{,}48\\text{ V}$ nhưng **quên dấu trừ định luật Lenz**. Vì từ thông $\\Phi_B$ tăng ($\\Delta\\Phi_B > 0$), suất điện động cảm ứng phải mang dấu âm để chống lại sự tăng đó.',
    },
    {
      id: 'B' as const,
      latex: String.raw`$\mathcal{E}_c = -0{,}48\text{ V}$`,
    },
    {
      id: 'C' as const,
      latex: String.raw`$\mathcal{E}_c = -4{,}0 \times 10^{-3}\text{ V}$`,
      trapDiagnosis:
        'Bạn đã **quên nhân với số vòng dây $N = 120$**. Khi khung dây có $N$ vòng nối tiếp, từ thông toàn phần là $\\Psi = N\\Phi_B$.',
    },
    {
      id: 'D' as const,
      latex: String.raw`$\mathcal{E}_c = -0{,}80\text{ V}$`,
      trapDiagnosis:
        'Bạn đã thay nhầm $B_2 = 0{,}50\\text{ T}$ thay vì **độ biến thiên $\\Delta B = B_2 - B_1 = 0{,}30\\text{ T}$** vào công thức.',
    },
  ] satisfies SampleOption[],
  explanationMarkdown: String.raw`Áp dụng định luật Faraday–Lenz cho khung $N$ vòng đặt vuông góc với $\vec{B}$ ($\alpha = 0^\circ$):

$$\mathcal{E}_c = -N \frac{\Delta \Phi_B}{\Delta t} = -N S \frac{B_2 - B_1}{\Delta t}$$

Thay các giá trị chuẩn SI:
$$\mathcal{E}_c = -120 \times (2{,}0 \times 10^{-3}) \times \frac{0{,}50 - 0{,}20}{0{,}15} = -0{,}48\text{ V}$$`,
  socraticQuickPrompts: [
    'Tại sao dấu trừ lại quan trọng?',
    'Nếu đổi chiều pháp tuyến n thì sao?',
  ],
};
