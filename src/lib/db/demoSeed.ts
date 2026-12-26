import { db, ensureUserStats } from '@/lib/db/dexie';
import type {
  ConceptStage,
  DocumentRecord,
  QuestionRecord,
  TopicRecord,
} from '@/types/arena';

let inFlightSeed: Promise<{ seeded: boolean; questionCount: number }> | null =
  null;

const NOW = 1733750000000;

export const DEMO_DOCUMENTS: DocumentRecord[] = [
  {
    id: 'doc-demo-physics',
    title: 'Vật Lý Đại Cương II: Điện Từ Học & Cơ Học Lượng Tử',
    fileName: 'Demo_VatLyDaiCuong_DienTu_LuongTu.md',
    fileType: 'demo',
    fileSizeBytes: 48200,
    pageCount: 24,
    status: 'ready',
    processedChunks: 4,
    totalChunks: 4,
    summary:
      'Bộ đề ôn thi cuối kì trọng tâm về Định luật Gauss, Cảm ứng điện từ Faraday-Maxwell, Hiện tượng quang điện, Bất định Heisenberg và Giếng thế 1D chuẩn hệ đơn vị SI.',
    createdAt: NOW,
  },
  {
    id: 'doc-demo-calculus',
    title: 'Giải Tích Đại Học: Tích Phân Bội, Chuỗi & Phương Trình Vi Phân',
    fileName: 'Demo_GiaiTich_TichPhanBoi_Chuoi_PTVP.md',
    fileType: 'demo',
    fileSizeBytes: 51600,
    pageCount: 28,
    status: 'ready',
    processedChunks: 5,
    totalChunks: 5,
    summary:
      'Hệ thống bài tập bản chất và bẫy đề thi cuối kì: Tích phân bội Jacobians, Công thức Green-Stokes, Chuỗi lũy thừa, Chuỗi Taylor và PTVP tuyến tính cấp 2.',
    createdAt: NOW + 1000,
  },
];

export const DEMO_TOPICS: TopicRecord[] = [
  {
    id: 'topic-phys-em',
    documentId: 'doc-demo-physics',
    title: 'Chương 1: Trường Tĩnh Điện, Gauss & Cảm Ứng Điện Từ',
    orderIndex: 0,
    priorityTag: 'high_yield',
    keyFormulasLatex: [
      '\\oint_S \\vec{E} \\cdot \\mathrm{d}\\vec{A} = \\frac{Q_{\\text{in}}}{\\varepsilon_0}',
      '\\mathcal{E} = -\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t}',
      '\\oint_C \\vec{B} \\cdot \\mathrm{d}\\vec{l} = \\mu_0 \\left(I_{\\text{enc}} + \\varepsilon_0 \\frac{\\mathrm{d}\\Phi_E}{\\mathrm{d}t}\\right)',
    ],
    summary:
      'Thông lượng điện trường, quy tắc dấu trừ Lenz, dòng điện dịch Maxwell và năng lượng mật độ trường điện từ.',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  },
  {
    id: 'topic-phys-quantum',
    documentId: 'doc-demo-physics',
    title: 'Chương 2: Lượng Tử Ánh Sáng & Phương Trình Schrödinger 1D',
    orderIndex: 1,
    priorityTag: 'trap_heavy',
    keyFormulasLatex: [
      'K_{\\max} = hf - \\phi = e V_s',
      '\\Delta x \\cdot \\Delta p_x \\ge \\frac{\\hbar}{2}',
      'E_n = \\frac{n^2 \\pi^2 \\hbar^2}{2 m L^2}, \\quad n = 1, 2, 3, \\dots',
    ],
    summary:
      'Hiệu ứng quang điện, tán xạ Compton, nguyên lý bất định và năng lượng lượng tử hóa trong giếng thế vô hạn.',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  },
  {
    id: 'topic-calc-integral',
    documentId: 'doc-demo-calculus',
    title: 'Chương 3: Tích Phân Bội, Đổi Biến Jacobian & Định Lý Green',
    orderIndex: 0,
    priorityTag: 'core',
    keyFormulasLatex: [
      '\\iint_D f(x,y)\\,\\mathrm{d}x\\,\\mathrm{d}y = \\iint_{D\'} f(r\\cos\\theta, r\\sin\\theta)\\, r\\,\\mathrm{d}r\\,\\mathrm{d}\\theta',
      '\\oint_C (P\\,\\mathrm{d}x + Q\\,\\mathrm{d}y) = \\iint_D \\left(\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}\\right)\\mathrm{d}x\\,\\mathrm{d}y',
    ],
    summary:
      'Định thức Jacobian trong tọa độ cực/trụ/cầu, điều kiện miền đơn liên cho định lý Green và định hướng đường biên.',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  },
  {
    id: 'topic-calc-series-ode',
    documentId: 'doc-demo-calculus',
    title: 'Chương 4: Chuỗi Số, Chuỗi Lũy Thừa & PTVP Tuyến Tính Cấp 2',
    orderIndex: 1,
    priorityTag: 'trap_heavy',
    keyFormulasLatex: [
      'R = \\lim_{n\\to\\infty} \\left|\\frac{a_n}{a_{n+1}}\\right|',
      'y\'\' + p y\' + q y = g(x)',
    ],
    summary:
      'Xét hội tụ đầu mút chuỗi lũy thừa, khai triển Maclaurin, phương trình đặc trưng có nghiệm kép và nghiệm riêng cộng hưởng.',
    masteryScore: 0,
    totalAttempts: 0,
    avgResponseMs: 0,
  },
];

export const DEMO_QUESTIONS_RAW: QuestionRecord[] = [
  // =========================================================================
  // TOPIC 1: Điện từ học (6 câu: 2 single, 2 multi, 1 short, 1 spot_the_error)
  // =========================================================================
  {
    id: 'q-demo-01',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'single_choice',
    difficulty: 1,
    isFeynmanCheck: true,
    trapCategory: 'Nhầm lẫn tính đối xứng định luật Gauss',
    stemLatex:
      'Một điện tích điểm $q = +4{,}0\\ \\mu\\text{C}$ nằm lệch tâm bên trong một mặt cầu kín bán kính $R$. Nếu tăng bán kính mặt cầu kín lên $2R$ (vẫn bao quanh $q$), thông lượng điện trường $\\Phi_E = \\oint_S \\vec{E} \\cdot \\mathrm{d}\\vec{A}$ qua mặt cầu thay đổi như thế nào?',
    intuitionHintLatex:
      'Theo định luật Gauss $\\Phi_E = \\frac{Q_{\\text{in}}}{\\varepsilon_0}$, thông lượng toàn phần phụ thuộc vào tổng điện tích nằm bên trong mặt kín hay phụ thuộc vào bán kính mặt cầu?',
    options: [
      {
        id: 'A',
        contentLatex: 'Giảm đi $4$ lần vì cường độ điện trường $E \\propto 1/R^2$.',
        trapDiagnosis:
          'Bẫy kinh điển! Đúng là $E$ giảm $4$ lần theo $1/R^2$, nhưng diện tích mặt cầu $A = 4\\pi R^2$ lại tăng $4$ lần nên tích $E \\cdot A$ triệt tiêu bán kính $R$.',
      },
      {
        id: 'B',
        contentLatex: 'Không đổi, vẫn bằng $\\frac{q}{\\varepsilon_0}$.',
        trapDiagnosis:
          'Chính xác! Định luật Gauss chỉ phụ thuộc tổng điện tích $Q_{\\text{in}}$ nằm trong mặt kín, bất kể bán kính hay vị trí lệch tâm bên trong mặt kín.',
      },
      {
        id: 'C',
        contentLatex: 'Tăng lên $2$ lần vì diện tích bao quanh tăng theo bán kính.',
        trapDiagnosis:
          'Sai về cả lũy thừa diện tích ($R^2$) lẫn việc bỏ qua sự suy giảm của cường độ điện trường $\\vec{E}$ theo khoảng cách.',
      },
      {
        id: 'D',
        contentLatex: 'Phụ thuộc vào khoảng cách từ $q$ đến tâm mặt cầu.',
        trapDiagnosis:
          'Vị trí lệch tâm làm mật độ đường sức tại từng điểm trên mặt cầu không đều, nhưng tổng số đường sức xuyên qua toàn bộ mặt kín vẫn bảo toàn.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Áp dụng định luật Gauss trong chân không:\n$$\\Phi_E = \\oint_S \\vec{E} \\cdot \\mathrm{d}\\vec{A} = \\frac{Q_{\\text{in}}}{\\varepsilon_0}$$\nVì điện tích $q$ vẫn nằm trọn bên trong mặt cầu mới bán kính $2R$ nên $Q_{\\text{in}} = q$ không đổi. Khi $R \\to 2R$, độ lớn điện trường giảm theo $1/r^2$ còn diện tích mặt tăng theo $r^2$, khiến thông lượng toàn phần $\\Phi_E$ **bất biến**.',
    socraticPrompts: [
      'Nếu đặt thêm một điện tích $-q$ ở ngay bên ngoài mặt cầu thì thông lượng qua mặt kín có đổi không?',
      'Vì sao vị trí lệch tâm của $q$ không làm thay đổi tích phân mặt kín?',
      'Trong trường hợp lệch tâm, ta có thể rút $E$ ra ngoài dấu tích phân $\\oint \\vec{E}\\cdot\\mathrm{d}\\vec{A}$ được không?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-02',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'single_choice',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Ngược dấu định luật Lenz & đạo hàm góc',
    stemLatex:
      'Một khung dây phẳng gồm $N = 10$ vòng, diện tích mỗi vòng $A = 0{,}05\\ \\text{m}^2$ đặt trong từ trường đều $B(t) = 0{,}40 \\cos(100\\pi t)\\ (\\text{T})$ có vectơ $\\vec{B}$ hợp với pháp tuyến $\\vec{n}$ của khung góc $\\theta = 60^\\circ$. Suất điện động cảm ứng cực đại trong khung là bao nhiêu?',
    intuitionHintLatex:
      'Tính từ thông $\\Phi_B(t) = N B(t) A \\cos\\theta$ trước, sau đó lấy biên độ của $-\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t}$. Đừng quên $\\cos 60^\\circ = 0{,}5$ và nhân hệ số $N$!',
    options: [
      {
        id: 'A',
        contentLatex: '$20\\pi\\ \\text{V}$',
        trapDiagnosis:
          'Bạn đã quên nhân hệ số $\\cos 60^\\circ = 0{,}5$ khi chiếu vectơ cảm ứng từ $\\vec{B}$ lên pháp tuyến $\\vec{n}$ của mặt khung.',
      },
      {
        id: 'B',
        contentLatex: '$10\\pi\\ \\text{V}$',
        trapDiagnosis:
          'Chính xác! $\\mathcal{E}_0 = N B_0 A \\omega \\cos 60^\\circ = 10 \\times 0{,}40 \\times 0{,}05 \\times 100\\pi \\times 0{,}5 = 10\\pi\\ \\text{V}$.',
      },
      {
        id: 'C',
        contentLatex: '$\\pi\\ \\text{V}$',
        trapDiagnosis:
          'Bạn đã bỏ quên số vòng dây $N = 10$ trong công thức từ thông toàn phần $\\Phi_{\\text{toàn}} = N B A \\cos\\theta$.',
      },
      {
        id: 'D',
        contentLatex: '$10\\pi\\sqrt{3}\\ \\text{V}$',
        trapDiagnosis:
          'Bẫy góc lượng giác! Đề bài cho góc hợp với **pháp tuyến** $\\vec{n}$ là $60^\\circ$ nên dùng $\\cos 60^\\circ$, không phải $\\sin 60^\\circ$.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Từ thông qua $N$ vòng dây tại thời điểm $t$:\n$$\\Phi_B(t) = N \\cdot B(t) \\cdot A \\cdot \\cos 60^\\circ = 10 \\cdot 0{,}40\\cos(100\\pi t) \\cdot 0{,}05 \\cdot 0{,}5 = 0{,}1\\cos(100\\pi t)\\ (\\text{Wb})$$\nSuất điện động cảm ứng:\n$$\\mathcal{E}(t) = -\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t} = 10\\pi \\sin(100\\pi t)\\ (\\text{V})$$\nDo đó suất điện động cực đại $\\mathcal{E}_0 = 10\\pi\\ \\text{V} \\approx 31{,}42\\ \\text{V}$.',
    socraticPrompts: [
      'Nếu đề nói $\\vec{B}$ hợp với **mặt phẳng khung dây** góc $60^\\circ$ thì ta phải dùng $\\sin 60^\\circ$ hay $\\cos 60^\\circ$?',
      'Tại thời điểm từ thông bằng $0$, độ lớn suất điện động cảm ứng đang đạt cực đại hay bằng $0$?',
      'Dấu trừ trong $\\mathcal{E} = -\\mathrm{d}\\Phi_B/\\mathrm{d}t$ có ý nghĩa vật lý gì đối với định luật bảo toàn năng lượng?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-03',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'multi_choice',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Điều kiện áp dụng hệ phương trình Maxwell',
    stemLatex:
      'Xét hệ bốn phương trình Maxwell trong chân không (không có nguồn tự do $\\rho = 0, \\vec{J} = \\vec{0}$). Những khẳng định nào sau đây **ĐÚNG**?',
    intuitionHintLatex:
      'Kiểm tra xem đường sức điện trường xoáy và đường sức từ trường có khép kín hay không, cũng như nguồn gốc tạo ra điện trường biến thiên và từ trường biến thiên.',
    options: [
      {
        id: 'A',
        contentLatex:
          '$\\oint_S \\vec{B} \\cdot \\mathrm{d}\\vec{A} = 0$ luôn đúng vì không tồn tại đơn cực từ cô lập.',
        trapDiagnosis:
          'Mệnh đề đúng: Định luật Gauss cho từ trường khẳng định đường sức từ luôn là đường cong kín.',
      },
      {
        id: 'B',
        contentLatex:
          'Từ trường biến thiên theo thời gian sinh ra điện trường xoáy có lưu số $\\oint_C \\vec{E} \\cdot \\mathrm{d}\\vec{l} = -\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t}$.',
        trapDiagnosis:
          'Mệnh đề đúng: Đây là định luật cảm ứng Faraday-Maxwell.',
      },
      {
        id: 'C',
        contentLatex:
          'Dòng điện dịch trong không gian giữa hai bản tụ điện đang nạp bằng $\\varepsilon_0 \\frac{\\mathrm{d}\\Phi_E}{\\mathrm{d}t}$ và vẫn gây ra từ trường xoáy.',
        trapDiagnosis:
          'Mệnh đề đúng: Số hạng bổ sung của Maxwell đảm bảo tính liên tục cho định luật Ampère-Maxwell.',
      },
      {
        id: 'D',
        contentLatex:
          'Lưu số của vectơ cường độ điện trường $\\oint_C \\vec{E} \\cdot \\mathrm{d}\\vec{l}$ luôn bằng $0$ trong mọi trường hợp biến thiên theo thời gian.',
        trapDiagnosis:
          'Sai! $\\oint \\vec{E}\\cdot\\mathrm{d}\\vec{l} = 0$ chỉ đúng cho **trường tĩnh điện** ($\\mathrm{d}\\vec{B}/\\mathrm{d}t = 0$). Khi có từ trường biến thiên, điện trường trở thành điện trường xoáy (không thế).',
      },
    ],
    correctOptionIds: ['A', 'B', 'C'],
    stepByStepSolutionLatex:
      'Trong chân không với $\\rho = 0, \\vec{J} = \\vec{0}$:\n1. $\\oint_S \\vec{B}\\cdot\\mathrm{d}\\vec{A} = 0$ luôn đúng (không có đơn cực từ).\n2. Định luật Faraday: $\\oint_C \\vec{E}\\cdot\\mathrm{d}\\vec{l} = -\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t} \\neq 0$ khi từ thông biến thiên.\n3. Định luật Ampère-Maxwell: dòng dịch $I_d = \\varepsilon_0 \\frac{\\mathrm{d}\\Phi_E}{\\mathrm{d}t}$ sinh ra từ trường xoáy ngay cả giữa hai bản tụ.\nVậy **A, B, C** đều đúng.',
    socraticPrompts: [
      'Tại sao phương trình $\\oint \\vec{E}\\cdot\\mathrm{d}\\vec{l} = 0$ bị vi phạm khi nam châm chuyển động lại gần vòng dây?',
      'Nếu giữa hai bản tụ điện phẳng không có hạt tải điện chạy qua, đại lượng nào đóng vai trò nối tiếp dòng dẫn $I$?',
      'Từ hệ phương trình Maxwell trong chân không, tốc độ truyền sóng điện từ $c$ liên hệ với $\\mu_0, \\varepsilon_0$ như thế nào?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-04',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'multi_choice',
    difficulty: 2,
    isFeynmanCheck: true,
    trapCategory: 'Mật độ năng lượng & tụ điện ngắt nguồn / giữ nguồn',
    stemLatex:
      'Một tụ điện phẳng không khí được tích điện đến hiệu điện thế $U_0$ rồi **ngắt khỏi nguồn điện**. Sau đó, ta kéo hai bản tụ ra xa để khoảng cách tăng gấp đôi ($d\' = 2d$). Những đại lượng nào sau đây **TĂNG GẤP ĐÔI**?',
    intuitionHintLatex:
      'Khi đã ngắt khỏi nguồn điện, đại lượng nào trên hai bản tụ được bảo toàn tuyệt đối? Từ $C = \\varepsilon_0 A / d$, hãy suy ra $U$ và năng lượng $W = \\frac{Q^2}{2C}$.',
    options: [
      {
        id: 'A',
        contentLatex: 'Hiệu điện thế $U$ giữa hai bản tụ điện.',
        trapDiagnosis:
          'Đúng! Vì $Q$ không đổi và $C\' = C/2$, nên $U\' = Q/C\' = 2U_0$ (tăng gấp đôi).',
      },
      {
        id: 'B',
        contentLatex: 'Năng lượng điện trường dự trữ $W$ trong tụ điện.',
        trapDiagnosis:
          'Đúng! Công cơ học bạn bỏ ra để kéo hai bản hút nhau làm $W\' = \\frac{Q^2}{2C\'} = 2W_0$ (tăng gấp đôi).',
      },
      {
        id: 'C',
        contentLatex: 'Cường độ điện trường $E$ giữa hai bản tụ.',
        trapDiagnosis:
          'Sai! $E = \\frac{\\sigma}{\\varepsilon_0} = \\frac{Q}{\\varepsilon_0 A}$ không phụ thuộc khoảng cách $d$ khi bỏ qua hiệu ứng rìa.',
      },
      {
        id: 'D',
        contentLatex: 'Điện dung $C$ của tụ điện.',
        trapDiagnosis:
          'Sai! $C = \\frac{\\varepsilon_0 A}{d}$ giảm đi một nửa chứ không tăng.',
      },
    ],
    correctOptionIds: ['A', 'B'],
    stepByStepSolutionLatex:
      'Vì đã **ngắt nguồn**, điện tích $Q$ trên tụ bảo toàn:\n- Điện dung giảm $2$ lần: $C\' = \\frac{\\varepsilon_0 A}{2d} = \\frac{C}{2}$.\n- Hiệu điện thế: $U\' = \\frac{Q}{C\'} = 2\\frac{Q}{C} = 2U_0$.\n- Năng lượng: $W\' = \\frac{Q^2}{2C\'} = 2\\frac{Q^2}{2C} = 2W_0$.\n- Cường độ điện trường: $E\' = \\frac{U\'}{2d} = \\frac{2U_0}{2d} = E_0$ (không đổi).',
    socraticPrompts: [
      'Năng lượng tăng thêm $\\Delta W = W_0$ lấy từ đâu ra?',
      'Nếu giữ tụ **vẫn nối với nguồn $U_0$** rồi kéo dãn $d\' = 2d$, thì $W$ và $Q$ thay đổi ngược lại thế nào?',
      'Mật độ năng lượng $u_E = \\frac{1}{2}\\varepsilon_0 E^2$ thay đổi hay giữ nguyên khi tăng thể tích tụ gấp đôi?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-05',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'short_answer',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Đổi đơn vị SI (mH -> H, cm -> m)',
    stemLatex:
      'Một cuộn cảm thuần có độ tự cảm $L = 40\\ \\text{mH}$ mang dòng điện tăng đều từ $0{,}5\\ \\text{A}$ lên $2{,}5\\ \\text{A}$ trong khoảng thời gian $\\Delta t = 20\\ \\text{ms}$. Tính độ lớn suất điện động tự cảm xuất hiện trong cuộn dây (theo đơn vị Volt $\\text{V}$).',
    intuitionHintLatex:
      'Dùng $|\\mathcal{E}_L| = L \\left|\\frac{\\Delta I}{\\Delta t}\\right|$ và nhớ đổi cả $L$ (từ $\\text{mH}$ sang $\\text{H}$) lẫn $\\Delta t$ (từ $\\text{ms}$ sang $\\text{s}$).',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: 4,
      tolerance: 0.05,
      unit: 'V',
      acceptedTexts: ['4', '4.0', '4,0', '4V', '4 V'],
    },
    stepByStepSolutionLatex:
      'Chuyển sang chuẩn SI:\n- $L = 40\\ \\text{mH} = 40 \\times 10^{-3}\\ \\text{H}$\n- $\\Delta I = 2{,}5 - 0{,}5 = 2{,}0\\ \\text{A}$\n- $\\Delta t = 20\\ \\text{ms} = 20 \\times 10^{-3}\\ \\text{s}$\nĐộ lớn suất điện động tự cảm:\n$$|\\mathcal{E}_L| = L\\frac{\\Delta I}{\\Delta t} = (40 \\times 10^{-3}) \\cdot \\frac{2{,}0}{20 \\times 10^{-3}} = 4\\ \\text{V}$$',
    socraticPrompts: [
      'Nếu không đổi cả hai đơn vị $10^{-3}$ ở tử và mẫu, kết quả có bị lệch bậc $10^3$ trong bài khác không?',
      'Năng lượng từ trường tích lũy trong cuộn cảm tại cuối khoảng thời gian này là bao nhiêu Joule?',
      'Dòng điện tăng thì suất điện động tự cảm đóng vai trò chống lại hay hỗ trợ sự tăng dòng?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-06',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-em',
    type: 'spot_the_error',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Sai phương trình chuyển động hoặc bỏ qua thành phần tích phân',
    stemLatex:
      'Một thanh dẫn chiều dài $L = 0{,}5\\ \\text{m}$ quay đều quanh một đầu với tốc độ góc $\\omega = 10\\ \\text{rad/s}$ trong từ trường đều $B = 0{,}2\\ \\text{T}$ vuông góc mặt phẳng quay. Sinh viên tính hiệu điện thế giữa hai đầu thanh theo 4 bước dưới đây. **Hãy chỉ ra bước BẮT ĐẦU mắc sai lầm!**',
    intuitionHintLatex:
      'Vận tốc dài của từng đoạn vi phân $\\mathrm{d}r$ trên thanh quay có bằng nhau mọi nơi như thanh tịnh tiến không?',
    options: [
      {
        id: 'A',
        contentLatex:
          'Bước 1: Xét phần tử dài $\\mathrm{d}r$ cách trục quay một khoảng $r \\in [0, L]$, vận tốc dài là $v(r) = \\omega r$.',
        trapDiagnosis:
          'Bước 1 đúng hoàn toàn: mọi điểm trên vật rắn quay quanh trục cố định đều có $v = \\omega r$.',
      },
      {
        id: 'B',
        contentLatex:
          'Bước 2: Suất điện động cảm ứng trên phần tử $\\mathrm{d}r$ là $\\mathrm{d}\\mathcal{E} = B v(r)\\,\\mathrm{d}r = B \\omega r\\,\\mathrm{d}r$.',
        trapDiagnosis:
          'Bước 2 đúng: lực Lorentz $q(\\vec{v}\\times\\vec{B})$ tác dụng dọc theo thanh cho $\\mathrm{d}\\mathcal{E} = B v\\,\\mathrm{d}r$.',
      },
      {
        id: 'C',
        contentLatex:
          'Bước 3: Lấy tích phân dọc theo thanh: $\\mathcal{E} = \\int_0^L B \\omega r\\,\\mathrm{d}r = B \\omega L^2$.',
        trapDiagnosis:
          'CHÍNH XÁC LÀ BƯỚC NÀY SAI! Nguyên hàm của $r$ là $\\frac{r^2}{2}$, nên phải có hệ số $\\frac{1}{2}$: $\\mathcal{E} = \\frac{1}{2} B \\omega L^2$.',
      },
      {
        id: 'D',
        contentLatex:
          'Bước 4: Thay số $B = 0{,}2\\ \\text{T},\\ \\omega = 10\\ \\text{rad/s},\\ L = 0{,}5\\ \\text{m} \\Rightarrow \\mathcal{E} = 0{,}5\\ \\text{V}$.',
        trapDiagnosis:
          'Bước 4 chỉ thay số từ kết quả sai của Bước 3 (nếu tính đúng ở Bước 3 thì đáp số phải là $0{,}25\\ \\text{V}$).',
      },
    ],
    correctOptionIds: ['C'],
    stepByStepSolutionLatex:
      'Sai lầm nằm tại **Bước 3** do tính sai nguyên hàm $\\int_0^L r\\,\\mathrm{d}r$:\n$$\\mathcal{E} = \\int_0^L B \\omega r\\,\\mathrm{d}r = \\frac{1}{2} B \\omega L^2$$\nThay số chuẩn SI: $\\mathcal{E} = \\frac{1}{2} \\cdot 0{,}2 \\cdot 10 \\cdot (0{,}5)^2 = 0{,}25\\ \\text{V}$.',
    socraticPrompts: [
      'Cách tính nhẩm bằng vận tốc trung bình $v_{\\text{tb}} = \\omega L / 2$ có cho cùng hệ số $1/2$ không?',
      'Nếu dùng diện tích tam giác/quạt quét $\\frac{\\mathrm{d}\\Phi_B}{\\mathrm{d}t} = B \\frac{1}{2} L^2 \\omega$, kết quả có khớp không?',
      'Đầu nào của thanh có điện thế cao hơn nếu $\\vec{B}$ hướng vào trong và thanh quay ngược chiều kim đồng hồ?',
    ],
    updatedAt: NOW,
  },

  // =========================================================================
  // TOPIC 2: Cơ học lượng tử (6 câu: 3 single, 1 multi, 1 short, 1 spot_the_error)
  // =========================================================================
  {
    id: 'q-demo-07',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'single_choice',
    difficulty: 1,
    isFeynmanCheck: true,
    trapCategory: 'Nhầm cường độ ánh sáng với tần số photon',
    stemLatex:
      'Trong thí nghiệm hiệu ứng quang điện với ánh sáng đơn sắc có tần số $f > f_0$ (với $f_0$ là giới hạn quang điện), nếu ta giữ nguyên tần số $f$ và **tăng gấp đôi cường độ chùm sáng** chiếu vào catôt thì điều gì xảy ra với động năng ban đầu cực đại $K_{\\max}$ của electron quang điện?',
    intuitionHintLatex:
      'Tăng cường độ chùm sáng cùng tần số $f$ tương ứng với tăng năng lượng mỗi photon hay tăng số lượng photon đập vào catôt mỗi giây?',
    options: [
      {
        id: 'A',
        contentLatex: '$K_{\\max}$ tăng gấp đôi vì công suất bức xạ tăng gấp đôi.',
        trapDiagnosis:
          'Nhầm lẫn với tiên đoán của vật lý cổ điển! Mỗi electron chỉ hấp thụ 1 photon có năng lượng $hf$ duy nhất.',
      },
      {
        id: 'B',
        contentLatex: '$K_{\\max}$ không đổi; chỉ có cường độ dòng quang điện bão hòa tăng gấp đôi.',
        trapDiagnosis:
          'Chính xác! Tăng cường độ sáng (cùng $f$) làm tăng số photon/giây, nên số electron bứt ra tăng gấp đôi nhưng $K_{\\max} = hf - \\phi$ giữ nguyên.',
      },
      {
        id: 'C',
        contentLatex: '$K_{\\max}$ tăng thêm $\\sqrt{2}$ lần theo biên độ điện trường sóng ánh sáng.',
        trapDiagnosis:
          'Sai! Đây lại là cách lập luận sóng điện từ cổ điển, không áp dụng được ở thang lượng tử.',
      },
      {
        id: 'D',
        contentLatex: 'Hiệu điện thế hãm $V_s$ cũng phải tăng gấp đôi để triệt tiêu dòng điện.',
        trapDiagnosis:
          'Vì $e V_s = K_{\\max}$ nên khi $K_{\\max}$ không đổi thì hiệu điện thế hãm $V_s$ cũng hoàn toàn không đổi.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Theo phương trình Einstein cho hiệu ứng quang điện:\n$$K_{\\max} = hf - \\phi = e V_s$$\n- Tăng cường độ $I$ ở cùng tần số $f$ nghĩa là tăng mật độ số photon đến catôt mỗi giây gấp $2$ lần.\n- Năng lượng của từng photon vẫn là $hf$, do đó $K_{\\max}$ và thế hãm $V_s$ **không đổi**, còn dòng quang điện bão hòa $I_{\\text{bh}}$ tăng gấp $2$ lần.',
    socraticPrompts: [
      'Để tăng hiệu điện thế hãm $V_s$, ta phải thay đổi đại lượng nào của chùm sáng?',
      'Nếu giảm cường độ sáng xuống rất yếu (với $f > f_0$), hiện tượng quang điện có bị trễ thời gian tích lũy năng lượng không?',
      'Ý nghĩa vật lý của công thoát $\\phi$ là gì?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-08',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'single_choice',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Nhầm trạng thái cơ bản n=1 với n=0 trong giếng thế',
    stemLatex:
      'Một hạt khối lượng $m$ bị giam trong giếng thế sâu vô hạn 1 chiều có bề rộng $L$ ($0 \\le x \\le L$). Tỷ số giữa mức năng lượng kích thích thứ hai và mức năng lượng trạng thái cơ bản là bao nhiêu?',
    intuitionHintLatex:
      'Trạng thái cơ bản ứng với $n = 1$. Hãy xác định đúng số lượng tử $n$ cho trạng thái kích thích **thứ hai** rồi dùng $E_n \\propto n^2$.',
    options: [
      {
        id: 'A',
        contentLatex: '$4$',
        trapDiagnosis:
          'Bẫy ngôn ngữ! $n=2$ là trạng thái kích thích **thứ nhất**, không phải thứ hai.',
      },
      {
        id: 'B',
        contentLatex: '$9$',
        trapDiagnosis:
          'Chính xác! Trạng thái cơ bản là $n=1$, kích thích thứ nhất là $n=2$, kích thích thứ hai là $n=3$, nên $E_3/E_1 = 3^2/1^2 = 9$.',
      },
      {
        id: 'C',
        contentLatex: '$3$',
        trapDiagnosis:
          'Bạn đã quên bình phương $n^2$ trong biểu thức năng lượng $E_n = \\frac{n^2 \\pi^2 \\hbar^2}{2 m L^2}$.',
      },
      {
        id: 'D',
        contentLatex: '$\\infty$ vì $E_0 = 0$ tại $n = 0$.',
        trapDiagnosis:
          'Sai! $n=0$ làm hàm sóng $\\psi(x) \\equiv 0$ (hạt không tồn tại), vi phạm điều kiện chuẩn hóa và nguyên lý bất định Heisenberg.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Mức năng lượng trong giếng thế 1D vô hạn:\n$$E_n = \\frac{n^2 \\pi^2 \\hbar^2}{2mL^2}, \\quad n = 1, 2, 3, \\dots$$\n- Trạng thái cơ bản: $n = 1 \\Rightarrow E_1$\n- Kích thích thứ nhất: $n = 2$\n- Kích thích thứ hai: $n = 3 \\Rightarrow E_3 = 9 E_1$\nVậy tỷ số $E_3 / E_1 = 9$.',
    socraticPrompts: [
      'Tại sao $n = 0$ không được phép tồn tại trong giếng thế vô hạn?',
      'Tại trạng thái $n = 2$, xác suất tìm thấy hạt tại chính giữa giếng ($x = L/2$) bằng bao nhiêu?',
      'Nếu giảm bề rộng giếng $L$ xuống một nửa, năng lượng điểm không $E_1$ thay đổi ra sao?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-09',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'single_choice',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Điều kiện chuẩn hóa hàm sóng bình phương biên độ',
    stemLatex:
      'Hàm sóng chuẩn hóa của hạt ở trạng thái cơ bản ($n=1$) trong giếng thế vô hạn $[0, L]$ có dạng $\\psi_1(x) = A \\sin\\left(\\frac{\\pi x}{L}\\right)$. Hằng số chuẩn hóa thực dương $A$ bằng bao nhiêu?',
    intuitionHintLatex:
      'Dùng điều kiện chuẩn hóa $\\int_0^L |\\psi_1(x)|^2\\,\\mathrm{d}x = 1$ kết hợp đẳng thức hạ bậc $\\sin^2\\alpha = \\frac{1 - \\cos 2\\alpha}{2}$.',
    options: [
      {
        id: 'A',
        contentLatex: '$\\frac{2}{L}$',
        trapDiagnosis:
          'Thiếu căn bậc hai! $\\frac{2}{L}$ là giá trị của $A^2$, không phải $A$.',
      },
      {
        id: 'B',
        contentLatex: '$\\sqrt{\\frac{2}{L}}$',
        trapDiagnosis:
          'Chính xác! $\\int_0^L A^2 \\sin^2(\\pi x/L)\\,\\mathrm{d}x = A^2 \\frac{L}{2} = 1 \\Rightarrow A = \\sqrt{2/L}$.',
      },
      {
        id: 'C',
        contentLatex: '$\\frac{1}{\\sqrt{L}}$',
        trapDiagnosis:
          'Quên hệ số $1/2$ từ trung bình của $\\sin^2(\\pi x/L)$ trên nửa chu kỳ $[0, L]$.',
      },
      {
        id: 'D',
        contentLatex: '$\\sqrt{\\frac{\\pi}{L}}$',
        trapDiagnosis:
          'Nhầm khi đổi biến $u = \\pi x / L$ dẫn đến đưa dư thừa hằng số $\\pi$ vào hệ số biên độ.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Từ điều kiện chuẩn hóa xác suất:\n$$\\int_0^L |\\psi_1(x)|^2\\,\\mathrm{d}x = A^2 \\int_0^L \\sin^2\\left(\\frac{\\pi x}{L}\\right)\\mathrm{d}x = A^2 \\int_0^L \\frac{1 - \\cos(2\\pi x/L)}{2}\\mathrm{d}x = A^2 \\cdot \\frac{L}{2} = 1$$\nSuy ra $A = \\sqrt{\\frac{2}{L}}$ (thứ nguyên $\\text{m}^{-1/2}$ chuẩn SI).',
    socraticPrompts: [
      'Thứ nguyên SI của $\\psi(x)$ trong bài toán 1D và bài toán 3D khác nhau như thế nào?',
      'Hằng số $A = \\sqrt{2/L}$ có thay đổi đối với các trạng thái kích thích $n=2, 3$ không?',
      'Nếu giếng đối xứng trên $[-L/2, L/2]$ thì $\\psi_1(x)$ đổi thành hàm $\\sin$ hay $\\cos$?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-10',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'multi_choice',
    difficulty: 2,
    isFeynmanCheck: true,
    trapCategory: 'Hiểu bản chất nguyên lý bất định & tán xạ Compton',
    stemLatex:
      'Những nhận định nào sau đây phản ánh **ĐÚNG** bản chất vật lý lượng tử?',
    intuitionHintLatex:
      'Phân biệt giữa sai số thiết bị đo cổ điển với giới hạn nội tại của sóng-hạt, và xét bước sóng Compton $\\Delta\\lambda$.',
    options: [
      {
        id: 'A',
        contentLatex:
          'Độ dịch bước sóng Compton $\\Delta\\lambda = \\frac{h}{m_e c}(1 - \\cos\\theta)$ không phụ thuộc vào bước sóng ánh sáng tới $\\lambda$.',
        trapDiagnosis:
          'Đúng! Độ dịch $\\Delta\\lambda$ chỉ phụ thuộc khối lượng hạt tán xạ và góc tán xạ $\\theta$.',
      },
      {
        id: 'B',
        contentLatex:
          'Nguyên lý bất định $\\Delta x\\,\\Delta p_x \\ge \\frac{\\hbar}{2}$ là giới hạn nội tại của tự nhiên do lưỡng tính sóng-hạt, không phải do đồng hồ đo kém chất lượng.',
        trapDiagnosis:
          'Đúng! Một bó sóng khu trú càng hẹp trong không gian $\\Delta x$ thì phổ số sóng $\\Delta k = \\Delta p_x / \\hbar$ càng trải rộng.',
      },
      {
        id: 'C',
        contentLatex:
          'Khi hiệu điện thế tăng tốc electron tăng gấp $4$ lần (phi tương đối tính), bước sóng de Broglie của electron giảm đi $2$ lần.',
        trapDiagnosis:
          'Đúng! $\\lambda = \\frac{h}{\\sqrt{2 m_e e U}} \\propto U^{-1/2}$, nên $U$ tăng $4$ lần làm $\\lambda$ giảm $2$ lần.',
      },
      {
        id: 'D',
        contentLatex:
          'Trong tán xạ Compton, photon có thể truyền toàn bộ $100\\%$ năng lượng cho electron tự do.',
        trapDiagnosis:
          'Sai! Để bảo toàn đồng thời cả năng lượng và động lượng cho electron tự do, photon tán xạ luôn còn lại một phần năng lượng ($\\lambda\' > \\lambda$).',
      },
    ],
    correctOptionIds: ['A', 'B', 'C'],
    stepByStepSolutionLatex:
      '- **A đúng:** $\\Delta\\lambda = \\lambda_C (1 - \\cos\\theta)$ độc lập với $\\lambda$ ban đầu.\n- **B đúng:** Hệ quả trực tiếp của biến đổi Fourier giữa không gian tọa độ và không gian động lượng.\n- **C đúng:** $p = \\sqrt{2m_e K} = \\sqrt{2m_e e U} \\Rightarrow \\lambda = h/p \\propto U^{-1/2}$.\n- **D sai:** Electron tự do không thể hấp thụ hoàn toàn 1 photon vì vi phạm bảo toàn 4-động lượng.',
    socraticPrompts: [
      'Tại sao hiện tượng tán xạ Compton dễ quan sát ở tia X hơn là ánh sáng khả kiến?',
      'Nếu dùng proton thay cho electron làm bia tán xạ thì bước sóng Compton thay đổi thế nào?',
      'Bó sóng có $\\Delta x \\to 0$ sẽ có phổ động lượng $\\Delta p_x$ như thế nào?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-11',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'short_answer',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Quy đổi eV sang Joule hoặc sử dụng hằng số h·c = 1240 eV·nm',
    stemLatex:
      'Chiếu bức xạ bước sóng $\\lambda = 248\\ \\text{nm}$ vào một tấm kim loại có công thoát $\\phi = 3{,}20\\ \\text{eV}$. Biết $hc \\approx 1240\\ \\text{eV}\\cdot\\text{nm}$. Tính hiệu điện thế hãm $V_s$ (theo đơn vị Volt $\\text{V}$).',
    intuitionHintLatex:
      'Tính năng lượng photon theo $\\text{eV}$ bằng $E = \\frac{1240}{\\lambda(\\text{nm})}$, lấy $E - \\phi$ để ra $K_{\\max}(\\text{eV})$, từ đó suy thẳng ra $V_s(\\text{V})$.',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: 1.8,
      tolerance: 0.05,
      unit: 'V',
      acceptedTexts: ['1.8', '1,8', '1.80', '1.8V', '1.8 V'],
    },
    stepByStepSolutionLatex:
      'Năng lượng của mỗi photon tới:\n$$E_{\\gamma} = \\frac{hc}{\\lambda} = \\frac{1240\\ \\text{eV}\\cdot\\text{nm}}{248\\ \\text{nm}} = 5{,}00\\ \\text{eV}$$\nĐộng năng cực đại:\n$$K_{\\max} = E_{\\gamma} - \\phi = 5{,}00 - 3{,}20 = 1{,}80\\ \\text{eV}$$\nVì $e V_s = K_{\\max}$ nên hiệu điện thế hãm $V_s = 1{,}80\\ \\text{V}$.',
    socraticPrompts: [
      'Nếu bài yêu cầu đáp số bằng Joule thì $K_{\\max}$ bằng bao nhiêu?',
      'Giới hạn quang điện $\\lambda_0$ của kim loại này là bao nhiêu $\\text{nm}$?',
      'Nếu giảm $\\lambda$ đi một nửa thì $V_s$ có tăng gấp đôi không?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-12',
    documentId: 'doc-demo-physics',
    topicId: 'topic-phys-quantum',
    type: 'spot_the_error',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Sai số hạng động năng hoặc giới hạn phi tương đối tính',
    stemLatex:
      'Một sinh viên tính động năng nhỏ nhất ước lượng của electron bị giam trong vùng kích thước $\\Delta x = 1{,}0\\ \\text{nm}$ theo 4 bước dưới đây. **Hãy chỉ ra bước BẮT ĐẦU mắc sai lầm!**',
    intuitionHintLatex:
      'Kiểm tra kỹ hệ số trong hệ thức bất định Heisenberg $\\Delta x\\,\\Delta p \\ge \\hbar/2$ và cách tính động năng từ động lượng.',
    options: [
      {
        id: 'A',
        contentLatex:
          'Bước 1: Dùng hệ thức bất định $\\Delta p \\approx \\frac{\\hbar}{2 \\Delta x}$ với $\\hbar = 1{,}055 \\times 10^{-34}\\ \\text{J}\\cdot\\text{s}$.',
        trapDiagnosis:
          'Bước 1 đúng: Đây là cận dưới chính xác của hệ thức bất định Heisenberg.',
      },
      {
        id: 'B',
        contentLatex:
          'Bước 2: Thay $\\Delta x = 10^{-9}\\ \\text{m} \\Rightarrow \\Delta p \\approx 5{,}275 \\times 10^{-26}\\ \\text{kg}\\cdot\\text{m/s}$.',
        trapDiagnosis:
          'Bước 2 đúng về cả giá trị số lẫn đơn vị SI.',
      },
      {
        id: 'C',
        contentLatex:
          'Bước 3: Áp dụng công thức động năng cổ điển $K_{\\min} \\approx \\frac{(\\Delta p)^2}{m_e}$ với $m_e = 9{,}11 \\times 10^{-31}\\ \\text{kg}$.',
        trapDiagnosis:
          'CHÍNH XÁC LÀ BƯỚC NÀY SAI! Công thức động năng phải là $K = \\frac{p^2}{2 m_e}$, sinh viên đã đánh mất hệ số $2$ ở mẫu số!',
      },
      {
        id: 'D',
        contentLatex:
          'Bước 4: Thu được $K_{\\min} \\approx 3{,}05 \\times 10^{-21}\\ \\text{J} \\approx 0{,}019\\ \\text{eV}$.',
        trapDiagnosis:
          'Bước 4 bị sai theo do thiếu chia $2$ từ Bước 3 (giá trị đúng phải là $\\approx 1{,}53 \\times 10^{-21}\\ \\text{J} \\approx 0{,}0095\\ \\text{eV}$).',
      },
    ],
    correctOptionIds: ['C'],
    stepByStepSolutionLatex:
      'Sai lầm ở **Bước 3**: Động năng phi tương đối tính là $K = \\frac{1}{2}m_e v^2 = \\frac{p^2}{2m_e}$, không phải $\\frac{p^2}{m_e}$.\nSửa lại:\n$$K_{\\min} \\approx \\frac{(\\Delta p)^2}{2m_e} = \\frac{(5{,}275 \\times 10^{-26})^2}{2 \\times 9{,}11 \\times 10^{-31}} \\approx 1{,}53 \\times 10^{-21}\\ \\text{J} \\approx 0{,}0095\\ \\text{eV}$$',
    socraticPrompts: [
      'Khi $\\Delta x$ thu hẹp xuống kích thước hạt nhân ($10^{-15}\\ \\text{m}$), công thức $p^2 / (2m_e)$ còn dùng được không?',
      'Vì sao electron không thể tồn tại bền vững bên trong hạt nhân nguyên tử?',
      'Nếu dùng $\\Delta p \\approx \\hbar / \\Delta x$ thì giá trị ước lượng thay đổi bao nhiêu lần?',
    ],
    updatedAt: NOW,
  },

  // =========================================================================
  // TOPIC 3: Giải tích - Tích phân bội & Green (6 câu: 3 single, 1 multi, 1 short, 1 spot_the_error)
  // =========================================================================
  {
    id: 'q-demo-13',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'single_choice',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Quên nhân Jacobian r hoặc sai cận góc theta',
    stemLatex:
      'Tính tích phân kép $I = \\iint_D (x^2 + y^2)\\,\\mathrm{d}x\\,\\mathrm{d}y$ trên miền nửa hình tròn phía trên $D = \\{(x,y) \\in \\mathbb{R}^2 : x^2 + y^2 \\le 4,\\ y \\ge 0\\}$.',
    intuitionHintLatex:
      'Đổi sang tọa độ cực $x = r\\cos\\theta,\\ y = r\\sin\\theta$ với $0 \\le r \\le 2$, $0 \\le \\theta \\le \\pi$ và nhớ phần tử diện tích $\\mathrm{d}A = r\\,\\mathrm{d}r\\,\\mathrm{d}\\theta$.',
    options: [
      {
        id: 'A',
        contentLatex: '$4\\pi$',
        trapDiagnosis:
          'Chính xác! $\\int_0^\\pi \\mathrm{d}\\theta \\int_0^2 r^2 \\cdot r\\,\\mathrm{d}r = \\pi \\cdot \\left[\\frac{r^4}{4}\\right]_0^2 = 4\\pi$.',
      },
      {
        id: 'B',
        contentLatex: '$\\frac{8\\pi}{3}$',
        trapDiagnosis:
          'Bẫy kinh điển! Bạn đã quên nhân định thức Jacobian $r$ vào biểu thức dưới dấu tích phân (làm thành $\\int_0^2 r^2\\,\\mathrm{d}r$ thay vì $\\int_0^2 r^3\\,\\mathrm{d}r$).',
      },
      {
        id: 'C',
        contentLatex: '$8\\pi$',
        trapDiagnosis:
          'Quên điều kiện $y \\ge 0$ nên lấy nhầm cận góc cả đường tròn $\\theta \\in [0, 2\\pi]$.',
      },
      {
        id: 'D',
        contentLatex: '$2\\pi$',
        trapDiagnosis:
          'Nhầm bán kính $R = 4$ với $R^2 = 4 \\Rightarrow R = 2$ hoặc sai hệ số nguyên hàm.',
      },
    ],
    correctOptionIds: ['A'],
    stepByStepSolutionLatex:
      'Chuyển sang tọa độ cực ($r \\in [0, 2],\\ \\theta \\in [0, \\pi]$ vì $y \\ge 0$):\n$$I = \\int_0^\\pi \\mathrm{d}\\theta \\int_0^2 (r^2) \\cdot r\\,\\mathrm{d}r = \\pi \\cdot \\left.\\frac{r^4}{4}\\right|_0^2 = \\pi \\cdot \\frac{16}{4} = 4\\pi$$',
    socraticPrompts: [
      'Trong tọa độ cực, ý nghĩa hình học của hệ số Jacobian $r$ trong $r\\,\\mathrm{d}r\\,\\mathrm{d}\\theta$ là gì?',
      'Nếu miền $D$ là $x^2 + y^2 \\le 2x$ thì cận của $r$ và $\\theta$ sẽ viết thế nào?',
      'Với tọa độ cầu $(r, \\theta, \\varphi)$, định thức Jacobian bằng bao nhiêu?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-14',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'single_choice',
    difficulty: 3,
    isFeynmanCheck: true,
    trapCategory: 'Vi phạm điều kiện trơn/đơn liên của Định lý Green tại gốc tọa độ',
    stemLatex:
      'Cho trường vectơ $\\vec{F}(x,y) = \\left(\\frac{-y}{x^2 + y^2},\\ \\frac{x}{x^2 + y^2}\\right)$ và đường tròn đơn vị $C: x^2 + y^2 = 1$ định hướng dương (ngược chiều kim đồng hồ). Khi áp dụng máy móc Định lý Green, ta tính được $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y} = 0$. Vậy giá trị thực sự của $\\oint_C \\vec{F} \\cdot \\mathrm{d}\\vec{r}$ bằng bao nhiêu?',
    intuitionHintLatex:
      'Hàm $P, Q$ có xác định và liên tục tại điểm $(0, 0)$ nằm bên trong đường tròn $C$ không? Hãy thử tham số hóa trực tiếp $x = \\cos t,\\ y = \\sin t$.',
    options: [
      {
        id: 'A',
        contentLatex: '$0$ theo đúng Định lý Green.',
        trapDiagnosis:
          'Bẫy cực nặng! Định lý Green yêu cầu $P, Q$ phải khả vi liên tục trên **toàn bộ miền đóng $D$** bao bởi $C$, nhưng $(0,0) \\in D$ là điểm kỳ dị!',
      },
      {
        id: 'B',
        contentLatex: '$2\\pi$',
        trapDiagnosis:
          'Chính xác! Vì có điểm kỳ dị tại gốc $(0,0)$, không thể áp dụng trực tiếp Định lý Green; tham số hóa trực tiếp cho $\\int_0^{2\\pi} (\\sin^2 t + \\cos^2 t)\\,\\mathrm{d}t = 2\\pi$.',
      },
      {
        id: 'C',
        contentLatex: '$-2\\pi$',
        trapDiagnosis:
          'Ngược dấu định hướng: đề cho chiều **dương** (ngược chiều kim đồng hồ).',
      },
      {
        id: 'D',
        contentLatex: 'Tích phân phân kỳ ra $+\\infty$.',
        trapDiagnosis:
          'Trên đường tròn $C: x^2+y^2 = 1$, mẫu số luôn bằng $1$ nên trường vectơ hoàn toàn trơn dọc theo đường cong $C$; chỉ kỳ dị tại $(0,0)$ bên trong miền thôi.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Tại $(0,0)$ nằm trong miền $D$, cả $P$ và $Q$ đều **không xác định**, nên giả thiết Định lý Green bị vi phạm trên $D$.\nTa tính trực tiếp bằng tham số hóa $C: x = \\cos t,\\ y = \\sin t,\\ t \\in [0, 2\\pi]$:\n$$\\oint_C \\frac{-y\\,\\mathrm{d}x + x\\,\\mathrm{d}y}{x^2 + y^2} = \\int_0^{2\\pi} \\frac{(-\\sin t)(-\\sin t) + (\\cos t)(\\cos t)}{1}\\,\\mathrm{d}t = \\int_0^{2\\pi} 1\\,\\mathrm{d}t = 2\\pi$$',
    socraticPrompts: [
      'Nếu đường cong kín $C\'$ KHÔNG bao quanh gốc $(0,0)$ thì $\\oint_{C\'} \\vec{F}\\cdot\\mathrm{d}\\vec{r}$ có bằng $0$ không?',
      'Làm sao dùng Định lý Green cho miền khoét lỗ hình vành khăn giữa hai đường tròn đồng tâm để giải thích kết quả $2\\pi$?',
      'Công tích phân đường loại 2 có liên hệ gì đến góc quét $\\mathrm{d}\\theta$ quanh gốc tọa độ?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-15',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'single_choice',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Đổi thứ tự lấy tích phân sai cận miền tam giác',
    stemLatex:
      'Đổi thứ tự lấy tích phân của biểu thức $I = \\int_0^1 \\mathrm{d}y \\int_y^1 e^{x^2}\\,\\mathrm{d}x$ rồi tính chính xác giá trị của $I$.',
    intuitionHintLatex:
      'Vẽ miền $D: 0 \\le y \\le 1,\\ y \\le x \\le 1$ trên mặt phẳng $Oxy$. Khi đổi sang $\\mathrm{d}x$ ở ngoài, $x$ chạy từ $0$ đến $1$ và $y$ chạy từ $0$ đến đâu?',
    options: [
      {
        id: 'A',
        contentLatex: '$\\frac{e - 1}{2}$',
        trapDiagnosis:
          'Chính xác! Sau khi đổi thứ tự, $I = \\int_0^1 \\mathrm{d}x \\int_0^x e^{x^2}\\,\\mathrm{d}y = \\int_0^1 x e^{x^2}\\,\\mathrm{d}x = \\frac{e - 1}{2}$.',
      },
      {
        id: 'B',
        contentLatex: '$e - 1$',
        trapDiagnosis:
          'Quên hệ số $1/2$ khi đổi biến $u = x^2 \\Rightarrow \\mathrm{d}u = 2x\\,\\mathrm{d}x$.',
      },
      {
        id: 'C',
        contentLatex: '$\\frac{e + 1}{2}$',
        trapDiagnosis:
          'Sai giá trị tại cận dưới $x=0$: $e^0 = 1$ nên $e^1 - e^0 = e - 1$, không phải cộng.',
      },
      {
        id: 'D',
        contentLatex: '$\\frac{1}{2}e$',
        trapDiagnosis:
          'Bạn đã bỏ sót giá trị $e^0 = 1$ khi thế cận dưới $x = 0$.',
      },
    ],
    correctOptionIds: ['A'],
    stepByStepSolutionLatex:
      'Miền lấy tích phân là tam giác $0 \\le y \\le x \\le 1$.\nĐổi thứ tự sang $\\int \\mathrm{d}x \\int \\mathrm{d}y$:\n$$I = \\int_0^1 \\left(\\int_0^x e^{x^2}\\,\\mathrm{d}y\\right)\\mathrm{d}x = \\int_0^1 x e^{x^2}\\,\\mathrm{d}x = \\left.\\frac{1}{2}e^{x^2}\\right|_0^1 = \\frac{e - 1}{2}$$',
    socraticPrompts: [
      'Tại sao không thể tính trực tiếp $\\int_y^1 e^{x^2}\\,\\mathrm{d}x$ bằng các hàm sơ cấp?',
      'Nếu giữ nguyên thứ tự mà đổi cận bừa thành $\\int_0^1 \\mathrm{d}x \\int_x^1 e^{x^2}\\,\\mathrm{d}y$ thì miền tích phân mới là phần nào của hình vuông?',
      'Kiểm tra nhanh tính dương của $I$: vì $e^{x^2} \\ge 1$ trên tam giác diện tích $1/2$, $I$ phải lớn hơn $0{,}5$; $\\frac{e-1}{2} \\approx 0{,}859$ có hợp lý không?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-16',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'multi_choice',
    difficulty: 2,
    isFeynmanCheck: true,
    trapCategory: 'Nhận diện tính chất đối xứng & Jacobian bội ba',
    stemLatex:
      'Cho hàm liên tục $f(x,y)$ và khối cầu $B = \\{(x,y,z) : x^2 + y^2 + z^2 \\le R^2\\}$. Những khẳng định nào sau đây **ĐÚNG**?',
    intuitionHintLatex:
      'Kiểm tra tính lẻ của hàm dưới dấu tích phân trên miền đối xứng và kiểm tra Jacobian của tọa độ trụ / tọa độ cầu.',
    options: [
      {
        id: 'A',
        contentLatex:
          '$\\iiint_B x y^2 e^{z^2}\\,\\mathrm{d}V = 0$ do miền $B$ đối xứng qua mặt phẳng $x=0$ và hàm dưới dấu tích phân lẻ theo $x$.',
        trapDiagnosis:
          'Đúng! Khi thay $x \\mapsto -x$, hàm đổi dấu còn miền $B$ giữ nguyên nên tích phân triệt tiêu bằng $0$.',
      },
      {
        id: 'B',
        contentLatex:
          'Trong tọa độ cầu $(r, \\theta, \\varphi)$ với $\\varphi$ là góc cực từ trục $Oz$, phần tử thể tích là $\\mathrm{d}V = r^2 \\sin\\varphi\\,\\mathrm{d}r\\,\\mathrm{d}\\varphi\\,\\mathrm{d}\\theta$.',
        trapDiagnosis:
          'Đúng! Đây là công thức Jacobian chuẩn của tọa độ cầu.',
      },
      {
        id: 'C',
        contentLatex:
          'Nếu $f(x,y) \\ge 0$ trên $D$ và ta thu nhỏ miền $D\' \\subset D$, thì $\\iint_{D\'} f\\,\\mathrm{d}A \\le \\iint_D f\\,\\mathrm{d}A$.',
        trapDiagnosis:
          'Đúng! Tính chất đơn điệu theo miền của tích phân hàm không âm.',
      },
      {
        id: 'D',
        contentLatex:
          'Trong tọa độ trụ $(r, \\theta, z)$, phần tử thể tích là $\\mathrm{d}V = r^2\\,\\mathrm{d}r\\,\\mathrm{d}\\theta\\,\\mathrm{d}z$.',
        trapDiagnosis:
          'Sai! Tọa độ trụ chỉ là tọa độ cực cộng thêm trục $z$, nên Jacobian vẫn là $r$, không phải $r^2$.',
      },
    ],
    correctOptionIds: ['A', 'B', 'C'],
    stepByStepSolutionLatex:
      '- **A đúng:** $g(-x,y,z) = -g(x,y,z)$ trên miền đối xứng qua $x=0$.\n- **B đúng:** Jacobian tọa độ cầu là $r^2\\sin\\varphi$.\n- **C đúng:** Vì $f \\ge 0$, phần bù $D \\setminus D\'$ đóng góp giá trị $\\ge 0$.\n- **D sai:** Jacobian tọa độ trụ là $r$, không phải $r^2$.',
    socraticPrompts: [
      'Nếu đổi sang hàm $x^2 y^2 e^{z^2}$ trên khối cầu $B$, tích phân có còn bằng $0$ không?',
      'Góc cực $\\varphi$ trong tọa độ cầu chạy trong đoạn $[0, \\pi]$ hay $[0, 2\\pi]$?',
      'Thử kiểm tra công thức $\\mathrm{d}V = r^2\\sin\\varphi\\,\\mathrm{d}r\\,\\mathrm{d}\\varphi\\,\\mathrm{d}\\theta$ bằng cách tính nhanh thể tích cầu $V = \\frac{4}{3}\\pi R^3$.',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-17',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'short_answer',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Định hướng biên trong Định lý Green',
    stemLatex:
      'Sử dụng Định lý Green để tính tích phân đường $I = \\oint_C (2y\\,\\mathrm{d}x + 5x\\,\\mathrm{d}y)$, trong đó $C$ là biên của hình vuông $[0, 2] \\times [0, 2]$ đi theo **chiều dương** (ngược chiều kim đồng hồ). Nhập kết quả số nguyên chính xác.',
    intuitionHintLatex:
      'Xác định $P = 2y,\\ Q = 5x$, tính $\\frac{\\partial Q}{\\partial x} - \\frac{\\partial P}{\\partial y}$ rồi nhân với diện tích hình vuông cạnh $2$.',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: 12,
      tolerance: 0.01,
      unit: '',
      acceptedTexts: ['12', '12.0'],
    },
    stepByStepSolutionLatex:
      'Áp dụng Định lý Green cho đường cong kín định hướng dương:\n$$I = \\iint_D \\left(\\frac{\\partial (5x)}{\\partial x} - \\frac{\\partial (2y)}{\\partial y}\\right)\\mathrm{d}x\\,\\mathrm{d}y = \\iint_D (5 - 2)\\,\\mathrm{d}A = 3 \\cdot \\text{Area}(D)$$\nVì $D = [0, 2] \\times [0, 2]$ có diện tích $2 \\times 2 = 4$, nên $I = 3 \\times 4 = 12$.',
    socraticPrompts: [
      'Nếu đề bài đảo ngược đường đi $C$ theo **chiều kim đồng hồ**, đáp số sẽ thành bao nhiêu?',
      'Nếu $P = 2y$ và $Q = 2x$ thì trường vectơ có phải trường bảo toàn (trường thế) không?',
      'Định lý Green thực chất là trường hợp riêng 2D của định lý tổng quát nào trong không gian 3D?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-18',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-integral',
    type: 'spot_the_error',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Đổi biến Jacobian thiếu trị tuyệt đối hoặc sai tích phân',
    stemLatex:
      'Để tính diện tích hình elip $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} \\le 1$ ($a, b > 0$), một sinh viên thực hiện phép đổi biến sang tọa độ cực mở rộng theo 4 bước dưới đây. **Hãy chỉ ra bước BẮT ĐẦU mắc sai lầm!**',
    intuitionHintLatex:
      'Tính lại cẩn thận định thức ma trận Jacobian $J = \\det \\frac{\\partial(x,y)}{\\partial(r,\\theta)}$.',
    options: [
      {
        id: 'A',
        contentLatex:
          'Bước 1: Đặt $x = a r \\cos\\theta$, $y = b r \\sin\\theta$ với $0 \\le r \\le 1$ và $0 \\le \\theta \\le 2\\pi$.',
        trapDiagnosis:
          'Bước 1 hoàn toàn đúng: $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = r^2 \\le 1 \\Leftrightarrow 0 \\le r \\le 1$.',
      },
      {
        id: 'B',
        contentLatex:
          'Bước 2: Lập ma trận Jacobian: $\\begin{pmatrix} a\\cos\\theta & -a r\\sin\\theta \\\\ b\\sin\\theta & b r\\cos\\theta \\end{pmatrix} \\Rightarrow |J| = (a + b) r$.',
        trapDiagnosis:
          'CHÍNH XÁC LÀ BƯỚC NÀY SAI! Định thức là $a b r \\cos^2\\theta - (-a b r \\sin^2\\theta) = a b r$, không phải $(a+b)r$!',
      },
      {
        id: 'C',
        contentLatex:
          'Bước 3: Thiết lập tích phân diện tích $S = \\int_0^{2\\pi} \\mathrm{d}\\theta \\int_0^1 (a+b)r\\,\\mathrm{d}r$.',
        trapDiagnosis:
          'Bước 3 chỉ kế thừa $|J|$ sai từ Bước 2.',
      },
      {
        id: 'D',
        contentLatex:
          'Bước 4: Kết luận diện tích hình elip là $S = \\pi(a + b)$.',
        trapDiagnosis:
          'Kiểm tra thứ nguyên: $(a+b)$ có đơn vị độ dài ($\\text{m}$), không thể là diện tích ($\\text{m}^2$)! Kết quả đúng phải là $\\pi a b$.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      'Sai lầm nằm ở **Bước 2**:\n$$J = \\det \\begin{pmatrix} a\\cos\\theta & -a r\\sin\\theta \\\\ b\\sin\\theta & b r\\cos\\theta \\end{pmatrix} = a b r (\\cos^2\\theta + \\sin^2\\theta) = a b r$$\nDo đó diện tích đúng là:\n$$S = \\int_0^{2\\pi} \\mathrm{d}\\theta \\int_0^1 a b r\\,\\mathrm{d}r = 2\\pi \\cdot \\frac{ab}{2} = \\pi a b$$',
    socraticPrompts: [
      'Chỉ bằng phép kiểm tra thứ nguyên (chiều dài $\\text{m}$ vs diện tích $\\text{m}^2$), làm sao phát hiện ngay Bước 4 vô lý?',
      'Thử trường hợp suy biến $a = b = R$: công thức $\\pi a b$ có khớp diện tích hình tròn $\\pi R^2$ không?',
      'Nếu đổi thứ tự biến $(r, \\theta) \\mapsto (\\theta, r)$ thì dấu của $\\det J$ âm, tại sao ta phải lấy trị tuyệt đối $|\\det J|$?',
    ],
    updatedAt: NOW,
  },

  // =========================================================================
  // TOPIC 4: Chuỗi & PTVP cấp 2 (6 câu: 2 single, 1 multi, 2 short, 1 spot_the_error)
  // =========================================================================
  {
    id: 'q-demo-19',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'single_choice',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Quên kiểm tra sự hội tụ tại hai điểm đầu mút của khoảng hội tụ',
    stemLatex:
      'Tìm **miền hội tụ** (khoảng chứa cả các đầu mút hội tụ nếu có) của chuỗi lũy thừa:\n$$\\sum_{n=1}^{\\infty} \\frac{(x - 2)^n}{n \\cdot 3^n}$$',
    intuitionHintLatex:
      'Tìm bán kính hội tụ $R = 3$ quanh tâm $x_0 = 2$ (tức khoảng $(-1, 5)$), sau đó thay riêng $x = -1$ và $x = 5$ để xét chuỗi số điều hòa/đan dấu.',
    options: [
      {
        id: 'A',
        contentLatex: '$(-1,\\ 5)$',
        trapDiagnosis:
          'Bẫy quen thuộc! Bạn tìm đúng bán kính $R = 3$ nhưng chưa thay $x = -1$ để kiểm tra đầu mút trái.',
      },
      {
        id: 'B',
        contentLatex: '$[-1,\\ 5)$',
        trapDiagnosis:
          'Chính xác! Tại $x = -1$ ta được chuỗi đan dấu $\\sum \\frac{(-1)^n}{n}$ hội tụ (theo Leibniz); tại $x = 5$ ta được chuỗi điều hòa $\\sum \\frac{1}{n}$ phân kỳ.',
      },
      {
        id: 'C',
        contentLatex: '$(-1,\\ 5]$',
        trapDiagnosis:
          'Ngược đầu mút! Tại $x = 5$ chuỗi trở thành $\\sum \\frac{1}{n}$ phân kỳ.',
      },
      {
        id: 'D',
        contentLatex: '$[-1,\\ 5]$',
        trapDiagnosis:
          'Không phải cả hai đầu mút đều hội tụ; chuỗi điều hòa $\\sum_{n=1}^\\infty \\frac{1}{n}$ phân kỳ.',
      },
    ],
    correctOptionIds: ['B'],
    stepByStepSolutionLatex:
      '1. Bán kính hội tụ: $R = \\lim_{n\\to\\infty} \\frac{n\\cdot 3^{n+1}}{(n+1)\\cdot 3^n} = 3$. Tâm $x_0 = 2 \\Rightarrow |x - 2| < 3 \\iff -1 < x < 5$.\n2. Tại $x = -1$: $\\sum_{n=1}^\\infty \\frac{(-3)^n}{n \\cdot 3^n} = \\sum_{n=1}^\\infty \\frac{(-1)^n}{n}$ **hội tụ** theo tiêu chuẩn Leibniz.\n3. Tại $x = 5$: $\\sum_{n=1}^\\infty \\frac{3^n}{n \\cdot 3^n} = \\sum_{n=1}^\\infty \\frac{1}{n}$ **phân kỳ**.\nVậy miền hội tụ là $[-1, 5)$.',
    socraticPrompts: [
      'Nếu chuỗi có $n^2$ ở mẫu số thay vì $n$, miền hội tụ có đóng tại cả hai đầu mút $[-1, 5]$ không?',
      'Vì sao tiêu chuẩn D\'Alembert cho $L = 1$ tại hai đầu mút nên không thể kết luận trực tiếp được?',
      'Trong khoảng $(-1, 5)$, chuỗi hội tụ tuyệt đối hay chỉ hội tụ có điều kiện?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-20',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'single_choice',
    difficulty: 2,
    isFeynmanCheck: true,
    trapCategory: 'Nhận diện dạng nghiệm riêng cộng hưởng PTVP cấp 2',
    stemLatex:
      'Cho phương trình vi phân tuyến tính hệ số hằng không thuần nhất: $y\'\' - 4y\' + 4y = 5e^{2x}$. Để tìm nghiệm riêng $y_p(x)$ bằng phương pháp hệ số bất định, ta phải thử dạng nào sau đây?',
    intuitionHintLatex:
      'Giải phương trình đặc trưng $r^2 - 4r + 4 = 0$ trước để xem $r = 2$ là nghiệm không, nghiệm đơn hay nghiệm **bội bậc 2**?',
    options: [
      {
        id: 'A',
        contentLatex: '$y_p(x) = A e^{2x}$',
        trapDiagnosis:
          'Bẫy cộng hưởng! $e^{2x}$ đã là nghiệm của phương trình thuần nhất nên thay vào vế trái sẽ ra $0$, không thể bằng $5e^{2x}$.',
      },
      {
        id: 'B',
        contentLatex: '$y_p(x) = A x e^{2x}$',
        trapDiagnosis:
          'Chưa đủ bậc cộng hưởng! Vì $r=2$ là nghiệm kép, $x e^{2x}$ cũng nằm trong không gian nghiệm thuần nhất $y_h = (C_1 + C_2 x)e^{2x}$.',
      },
      {
        id: 'C',
        contentLatex: '$y_p(x) = A x^2 e^{2x}$',
        trapDiagnosis:
          'Chính xác! Vì $r = 2$ là nghiệm bội $s = 2$ của phương trình đặc trưng $(r - 2)^2 = 0$, ta phải nhân thêm $x^2$.',
      },
      {
        id: 'D',
        contentLatex: '$y_p(x) = (A x + B) e^{2x}$',
        trapDiagnosis:
          'Cả $A x e^{2x}$ và $B e^{2x}$ đều bị triệt tiêu hoàn toàn bởi vế trái $(D - 2)^2$.',
      },
    ],
    correctOptionIds: ['C'],
    stepByStepSolutionLatex:
      'Phương trình đặc trưng của vế thuần nhất:\n$$r^2 - 4r + 4 = (r - 2)^2 = 0 \\implies r_1 = r_2 = 2\\ \\text{(nghiệm bội 2)}$$\nNghiệm tổng quát thuần nhất là $y_h(x) = (C_1 + C_2 x)e^{2x}$.\nVì số mũ $k = 2$ ở vế phải $5e^{2x}$ trùng với nghiệm bội $s = 2$, dạng nghiệm riêng đúng phải là:\n$$y_p(x) = A x^2 e^{2x}$$',
    socraticPrompts: [
      'Với $y_p = A x^2 e^{2x}$, nếu thay vào PTVP thì hệ số $A$ cụ thể bằng bao nhiêu?',
      'Về mặt vật lý dao động cưỡng bức, hiện tượng phải nhân thêm $x$ hoặc $x^2$ vào nghiệm riêng tương ứng với hiện tượng gì?',
      'Nếu vế phải là $5e^{3x}$ thay vì $5e^{2x}$, dạng $y_p$ sẽ đơn giản thành gì?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-21',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'multi_choice',
    difficulty: 1,
    isFeynmanCheck: true,
    trapCategory: 'Điều kiện cần và tiêu chuẩn hội tụ chuỗi số dương',
    stemLatex:
      'Xét chuỗi số thực $\\sum_{n=1}^{\\infty} a_n$. Những phát biểu nào sau đây **ĐÚNG**?',
    intuitionHintLatex:
      'Phân biệt thật kỹ giữa "điều kiện cần" ($\\lim a_n = 0$) và "điều kiện đủ". Nhớ lại chuỗi điều hòa $\\sum 1/n$!',
    options: [
      {
        id: 'A',
        contentLatex:
          'Nếu $\\lim_{n\\to\\infty} a_n \\neq 0$ (hoặc không tồn tại giới hạn), chuỗi $\\sum a_n$ chắc chắn phân kỳ.',
        trapDiagnosis:
          'Đúng! Đây là Tiêu chuẩn phân kỳ (Test for Divergence).',
      },
      {
        id: 'B',
        contentLatex:
          'Nếu chuỗi $\\sum |a_n|$ hội tụ (hội tụ tuyệt đối) thì chuỗi $\\sum a_n$ cũng hội tụ.',
        trapDiagnosis:
          'Đúng! Hội tụ tuyệt đối luôn kéo theo hội tụ.',
      },
      {
        id: 'C',
        contentLatex:
          'Chuỗi $p$-series $\\sum_{n=1}^\\infty \\frac{1}{n^p}$ hội tụ khi và chỉ khi $p > 1$.',
        trapDiagnosis:
          'Đúng! Tại $p = 1$ chuỗi điều hòa phân kỳ, với $p > 1$ thì hội tụ.',
      },
      {
        id: 'D',
        contentLatex:
          'Nếu $\\lim_{n\\to\\infty} a_n = 0$ thì chuỗi $\\sum a_n$ chắc chắn hội tụ.',
        trapDiagnosis:
          'Bẫy kinh điển nhất môn Giải tích! Phản ví dụ: $a_n = 1/n \\to 0$ nhưng $\\sum 1/n$ phân kỳ ra $+\\infty$.',
      },
    ],
    correctOptionIds: ['A', 'B', 'C'],
    stepByStepSolutionLatex:
      '- **A đúng:** Đảo mệnh đề của điều kiện cần ($\\sum a_n$ hội tụ $\\Rightarrow \\lim a_n = 0$).\n- **B đúng:** Định lý hội tụ tuyệt đối.\n- **C đúng:** Kết quả chuẩn từ tiêu chuẩn tích phân cho $\\int_1^\\infty x^{-p}\\,\\mathrm{d}x$.\n- **D sai:** $\\lim a_n = 0$ chỉ là điều kiện **cần**, không phải điều kiện **đủ**.',
    socraticPrompts: [
      'Cho một ví dụ chuỗi đan dấu hội tụ nhưng không hội tụ tuyệt đối (hội tụ có điều kiện).',
      'Khi gặp chuỗi $\\sum \\frac{n}{2n + 1}$, bạn nên áp dụng phép thử nào đầu tiên trong vòng 2 giây?',
      'Chuỗi hình học $\\sum_{n=0}^\\infty q^n$ hội tụ khi nào và tổng bằng bao nhiêu?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-22',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'short_answer',
    difficulty: 2,
    isFeynmanCheck: false,
    trapCategory: 'Tính sai tổng chuỗi cấp số nhân do chỉ số bắt đầu n=1 vs n=0',
    stemLatex:
      'Tính tổng chính xác của chuỗi số hình học hội tụ sau:\n$$S = \\sum_{n=1}^{\\infty} \\frac{2^{n}}{3^{n+1}}$$',
    intuitionHintLatex:
      'Viết rõ số hạng đầu tiên $u_1$ tại $n = 1$ và công bội $q$, rồi áp dụng công thức $S = \\frac{u_1}{1 - q}$. Đừng nhầm lẫn với trường hợp bắt đầu từ $n = 0$!',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: 0.6666667,
      tolerance: 0.015,
      unit: '',
      acceptedTexts: ['2/3', '0.67', '0.667', '0,67', '0,667'],
    },
    stepByStepSolutionLatex:
      'Tại $n = 1$, số hạng đầu tiên là:\n$$u_1 = \\frac{2^1}{3^{1+1}} = \\frac{2}{9}$$\nCông bội là $q = \\frac{2}{3}$ (thỏa $|q| < 1$).\nTổng của chuỗi:\n$$S = \\frac{u_1}{1 - q} = \\frac{2/9}{1 - 2/3} = \\frac{2/9}{1/3} = \\frac{2}{3}$$',
    socraticPrompts: [
      'Nếu tổng bắt đầu từ $n = 0$ thay vì $n = 1$, giá trị $S$ thay đổi thành bao nhiêu?',
      'Làm sao kiểm tra nhanh bằng cách cộng 3 số hạng đầu tiên xem $2/3 \\approx 0{,}667$ có hợp lý không?',
      'Nếu công bội là $-2/3$ thì tổng $S$ bằng bao nhiêu?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-23',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'short_answer',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Tìm hệ số chuỗi Taylor từ đạo hàm bậc cao',
    stemLatex:
      'Cho hàm $f(x) = \\ln(1 + 2x^2)$. Tìm hệ số của $x^4$ trong khai triển chuỗi Maclaurin của $f(x)$ quanh $x = 0$.',
    intuitionHintLatex:
      'Dùng khai triển chuẩn $\\ln(1 + u) = u - \\frac{u^2}{2} + \\frac{u^3}{3} - \\cdots$ và thế $u = 2x^2$.',
    options: [],
    correctOptionIds: [],
    shortAnswerSpec: {
      numericValue: -2,
      tolerance: 0.001,
      unit: '',
      acceptedTexts: ['-2', '-2.0'],
    },
    stepByStepSolutionLatex:
      'Khai triển Maclaurin chuẩn của $\\ln(1+u)$ với $|u| < 1$:\n$$\\ln(1 + u) = u - \\frac{u^2}{2} + \\frac{u^3}{3} - \\cdots$$\nThay $u = 2x^2$:\n$$\\ln(1 + 2x^2) = 2x^2 - \\frac{(2x^2)^2}{2} + \\cdots = 2x^2 - 2x^4 + \\cdots$$\nVậy hệ số của $x^4$ là $-2$.',
    socraticPrompts: [
      'Từ hệ số của $x^4$ bằng $-2$, suy ra đạo hàm cấp 4 tại $0$, tức $f^{(4)}(0)$, bằng bao nhiêu?',
      'Miền hội tụ của khai triển $\\ln(1 + 2x^2)$ này là gì?',
      'Tại sao thay trực tiếp $u = 2x^2$ nhanh và ít sai dấu hơn việc đạo hàm 4 lần?',
    ],
    updatedAt: NOW,
  },
  {
    id: 'q-demo-24',
    documentId: 'doc-demo-calculus',
    topicId: 'topic-calc-series-ode',
    type: 'spot_the_error',
    difficulty: 3,
    isFeynmanCheck: false,
    trapCategory: 'Sai nghiệm tổng quát khi phương trình đặc trưng có nghiệm phức liên hợp',
    stemLatex:
      'Giải bài toán giá trị ban đầu: $y\'\' + 2y\' + 5y = 0$ với $y(0) = 1,\\ y\'(0) = 3$. Sinh viên thực hiện 4 bước dưới đây. **Hãy chỉ ra bước BẮT ĐẦU mắc sai lầm!**',
    intuitionHintLatex:
      'Kiểm tra phần thực $\\alpha$ và phần ảo $\\beta$ khi giải phương trình bậc hai $r^2 + 2r + 5 = 0$, và kiểm tra phép đạo hàm $y\'(x)$ ở bước thế điều kiện đầu.',
    options: [
      {
        id: 'A',
        contentLatex:
          'Bước 1: Phương trình đặc trưng $r^2 + 2r + 5 = 0$ có nghiệm $r = -1 \\pm 2i$.',
        trapDiagnosis:
          'Bước 1 đúng: $(r+1)^2 = -4 \\implies r = -1 \\pm 2i$.',
      },
      {
        id: 'B',
        contentLatex:
          'Bước 2: Nghiệm tổng quát có dạng $y(x) = e^{-x}(C_1 \\cos 2x + C_2 \\sin 2x)$.',
        trapDiagnosis:
          'Bước 2 đúng hoàn toàn theo công thức nghiệm phức $\\alpha = -1,\\ \\beta = 2$.',
      },
      {
        id: 'C',
        contentLatex:
          'Bước 3: Thay $y(0) = 1 \\Rightarrow C_1 = 1$. Đạo hàm: $y\'(x) = e^{-x}(-2\\sin 2x + 2C_2\\cos 2x)$.',
        trapDiagnosis:
          'CHÍNH XÁC LÀ BƯỚC NÀY SAI! Sinh viên đã áp dụng thiếu quy tắc đạo hàm tích $(u v)\' = u\'v + u v\'$, bỏ quên số hạng $-e^{-x}(C_1\\cos 2x + C_2\\sin 2x)$!',
      },
      {
        id: 'D',
        contentLatex:
          'Bước 4: Thế $y\'(0) = 3 \\Rightarrow 2C_2 = 3 \\Rightarrow C_2 = 1{,}5$.',
        trapDiagnosis:
          'Bước 4 tính sai $C_2$ do đạo hàm sai ở Bước 3 (nếu đạo hàm đúng thì $-1 + 2C_2 = 3 \\Rightarrow C_2 = 2$).',
      },
    ],
    correctOptionIds: ['C'],
    stepByStepSolutionLatex:
      'Sai lầm tại **Bước 3** do quên đạo hàm thừa số $e^{-x}$ trong quy tắc tích:\n$$y\'(x) = -e^{-x}(C_1\\cos 2x + C_2\\sin 2x) + e^{-x}(-2C_1\\sin 2x + 2C_2\\cos 2x)$$\nThay $x = 0$ với $C_1 = 1$:\n$$y\'(0) = -1 + 2C_2 = 3 \\implies C_2 = 2$$\nNghiệm đúng là $y(x) = e^{-x}(\\cos 2x + 2\\sin 2x)$.',
    socraticPrompts: [
      'Khi $x \\to +\\infty$, thừa số $e^{-x}$ làm dao động của hệ tiến về đâu?',
      'Nếu không có số hạng $2y\'$ (tức không có lực cản nhớt), nghiệm có dạng dao động điều hòa thuần túy nào?',
      'Mẹo kiểm tra lại nghiệm $y(x) = e^{-x}(\\cos 2x + 2\\sin 2x)$ bằng cách kiểm tra $y(0)$ và $y\'(0)$ nhanh nhất là gì?',
    ],
    updatedAt: NOW,
  },
];

const DEMO_GROUNDING: Record<string, { page: number; section: string }> = {
  'q-demo-01': { page: 3, section: '§1.1 Định luật Gauss & Thông lượng điện' },
  'q-demo-02': { page: 7, section: '§1.2 Cảm ứng điện từ Faraday-Lenz' },
  'q-demo-03': { page: 10, section: '§1.3 Hệ phương trình Maxwell' },
  'q-demo-04': { page: 5, section: '§1.1 Năng lượng tụ điện & Điện trường' },
  'q-demo-05': { page: 8, section: '§1.2 Hiện tượng tự cảm' },
  'q-demo-06': { page: 9, section: '§1.2 Suất điện động cảm ứng thanh quay' },
  'q-demo-07': { page: 14, section: '§2.1 Hiệu ứng quang điện Einstein' },
  'q-demo-08': { page: 19, section: '§2.3 Hạt trong giếng thế 1D vô hạn' },
  'q-demo-09': { page: 20, section: '§2.3 Chuẩn hóa hàm sóng Schrödinger' },
  'q-demo-10': { page: 16, section: '§2.2 Tán xạ Compton & Nguyên lý bất định' },
  'q-demo-11': { page: 15, section: '§2.1 Bài toán thế hãm quang điện' },
  'q-demo-12': { page: 17, section: '§2.2 Hệ thức bất định Heisenberg' },
  'q-demo-13': { page: 4, section: '§3.1 Tích phân kép & Tọa độ cực' },
  'q-demo-14': { page: 11, section: '§3.3 Định lý Green & Điểm kỳ dị' },
  'q-demo-15': { page: 6, section: '§3.1 Đổi thứ tự lấy tích phân' },
  'q-demo-16': { page: 9, section: '§3.2 Tích phân bội ba tọa độ trụ & cầu' },
  'q-demo-17': { page: 12, section: '§3.3 Ứng dụng Định lý Green' },
  'q-demo-18': { page: 5, section: '§3.1 Định thức Jacobian tổng quát' },
  'q-demo-19': { page: 18, section: '§4.2 Bán kính & Miền hội tụ chuỗi lũy thừa' },
  'q-demo-20': { page: 24, section: '§4.3 PTVP cấp 2 & Cộng hưởng nghiệm riêng' },
  'q-demo-21': { page: 16, section: '§4.1 Tiêu chuẩn hội tụ chuỗi số' },
  'q-demo-22': { page: 15, section: '§4.1 Tổng chuỗi cấp số nhân' },
  'q-demo-23': { page: 20, section: '§4.2 Khai triển chuỗi Taylor-Maclaurin' },
  'q-demo-24': { page: 23, section: '§4.3 Phương trình đặc trưng nghiệm phức' },
};

const DEMO_CONCEPT_META: Record<
  string,
  { stage: ConceptStage; takeaway: string }
> = {
  // Topic 1: Điện từ học (1 origin, 1 formula, 1 intuition, 1 boundary, 1 trap, 1 application)
  'q-demo-01': {
    stage: 'origin',
    takeaway:
      'Thông lượng Gauss $\\Phi_E = Q_{\\text{in}}/\\varepsilon_0$ chỉ phụ thuộc điện tích bên trong mặt kín, độc lập với bán kính.',
  },
  'q-demo-02': {
    stage: 'application',
    takeaway:
      'Góc $\\theta$ trong $\\Phi_B = NBA\\cos\\theta$ luôn đo từ pháp tuyến $\\vec{n}$, và biên độ EMF là $NBA\\omega\\cos\\theta$.',
  },
  'q-demo-03': {
    stage: 'boundary',
    takeaway:
      'Chỉ trường tĩnh điện mới có $\\oint \\vec{E}\\cdot d\\vec{l} = 0$; khi $\\vec{B}$ biến thiên, $\\vec{E}$ là trường xoáy không thế.',
  },
  'q-demo-04': {
    stage: 'intuition',
    takeaway:
      'Tụ ngắt nguồn giữ $Q$ không đổi: kéo dãn $d$ gấp $2$ làm $C$ giảm $2$, còn $U$ và $W = Q^2/(2C)$ tăng gấp $2$.',
  },
  'q-demo-05': {
    stage: 'formula',
    takeaway:
      'Độ lớn EMF tự cảm $|\\mathcal{E}_L| = L|\\Delta I/\\Delta t|$ — bắt buộc đổi $L, \\Delta t$ sang $\\text{H}$ và $\\text{s}$ chuẩn SI.',
  },
  'q-demo-06': {
    stage: 'trap',
    takeaway:
      'Thanh quay trong từ trường đều có $v(r) = \\omega r$, tích phân cho hệ số $\\frac{1}{2}$: $\\mathcal{E} = \\frac{1}{2}B\\omega L^2$.',
  },

  // Topic 2: Cơ học lượng tử (6 nấc trọn vẹn)
  'q-demo-07': {
    stage: 'origin',
    takeaway:
      'Tăng cường độ sáng cùng tần số $f$ chỉ tăng số photon/giây ($I_{\\text{bh}}\\uparrow$), không làm tăng $K_{\\max} = hf - \\phi$.',
  },
  'q-demo-08': {
    stage: 'formula',
    takeaway:
      'Giếng thế vô hạn 1D bắt đầu từ $n = 1$ (không có $n = 0$) và mức năng lượng tỉ lệ $E_n \\propto n^2$.',
  },
  'q-demo-09': {
    stage: 'boundary',
    takeaway:
      'Chuẩn hóa $\\int_0^L |\\psi|^2 dx = 1$ cho biên độ $A = \\sqrt{2/L}$ (đừng quên lấy căn bậc hai!).',
  },
  'q-demo-10': {
    stage: 'intuition',
    takeaway:
      'Bất định $\\Delta x\\Delta p_x \\ge \\hbar/2$ là bản chất sóng-hạt nội tại; Compton $\\Delta\\lambda$ độc lập bước sóng tới.',
  },
  'q-demo-11': {
    stage: 'application',
    takeaway:
      'Quang điện dùng nhanh $hc \\approx 1240\\,\\text{eV}\\cdot\\text{nm}$: $eV_s = K_{\\max} = hc/\\lambda - \\phi$.',
  },
  'q-demo-12': {
    stage: 'trap',
    takeaway:
      'Động năng phi tương đối tính là $K = \\frac{p^2}{2m_e}$ — lỗi kinh điển là quên số $2$ ở mẫu số.',
  },

  // Topic 3: Tích phân bội & Green (6 nấc trọn vẹn)
  'q-demo-13': {
    stage: 'formula',
    takeaway:
      'Tọa độ cực luôn phải nhân định thức Jacobian $r$: $dA = r\\,dr\\,d\\theta$ và đúng cận góc miền.',
  },
  'q-demo-14': {
    stage: 'boundary',
    takeaway:
      'Định lý Green đòi hỏi $P, Q$ khả vi liên tục trên **toàn bộ miền đóng $D$**; nếu có điểm kỳ dị bên trong phải tham số hóa trực tiếp.',
  },
  'q-demo-15': {
    stage: 'application',
    takeaway:
      'Đổi thứ tự tích phân giữ nguyên miền $0 \\le y \\le x \\le 1$ để xuất hiện nhân tử $x$ giúp lấy nguyên hàm $e^{x^2}$.',
  },
  'q-demo-16': {
    stage: 'intuition',
    takeaway:
      'Hàm lẻ theo 1 biến trên miền đối xứng cho tích phân $= 0$; Jacobian trụ là $r$, cầu là $r^2\\sin\\varphi$.',
  },
  'q-demo-17': {
    stage: 'origin',
    takeaway:
      'Green biến tích phân đường kín ngược chiều kim đồng hồ thành tích phân kép của $(\\partial Q/\\partial x - \\partial P/\\partial y)$.',
  },
  'q-demo-18': {
    stage: 'trap',
    takeaway:
      'Định thức Jacobian elip là $|J| = abr$ (kiểm tra thứ nguyên diện tích $\\pi ab$ có đơn vị $\\text{m}^2$, không phải $\\pi(a+b)$!).',
  },

  // Topic 4: Chuỗi & PTVP cấp 2 (6 nấc trọn vẹn)
  'q-demo-19': {
    stage: 'boundary',
    takeaway:
      'Luôn thử riêng hai đầu mút khoảng hội tụ chuỗi lũy thừa — tiêu chuẩn D\'Alembert không kết luận được tại $L = 1$.',
  },
  'q-demo-20': {
    stage: 'intuition',
    takeaway:
      'Khi số mũ vế phải trùng nghiệm bội $s$ của PT đặc trưng, phải nhân thêm $x^s$ vào nghiệm riêng cộng hưởng.',
  },
  'q-demo-21': {
    stage: 'origin',
    takeaway:
      '$\\lim a_n = 0$ chỉ là điều kiện **cần** (phản ví dụ chuỗi điều hòa $\\sum 1/n$ phân kỳ); $p$-series hội tụ khi $p > 1$.',
  },
  'q-demo-22': {
    stage: 'formula',
    takeaway:
      'Tổng cấp số nhân $S = \\frac{u_1}{1 - q}$ ($|q|<1$) — luôn kiểm tra chỉ số bắt đầu $n=1$ hay $n=0$.',
  },
  'q-demo-23': {
    stage: 'application',
    takeaway:
      'Thế trực tiếp $u = 2x^2$ vào khai triển Maclaurin chuẩn $\\ln(1+u) = u - u^2/2 + \\cdots$ nhanh và ít nhầm dấu hơn đạo hàm bậc cao.',
  },
  'q-demo-24': {
    stage: 'trap',
    takeaway:
      'Đạo hàm nghiệm $e^{-x}(C_1\\cos 2x + C_2\\sin 2x)$ bắt buộc dùng quy tắc tích $(uv)\' = u\'v + uv\'$.',
  },
};

export const DEMO_QUESTIONS: QuestionRecord[] = DEMO_QUESTIONS_RAW.map((q) => ({
  ...q,
  sourcePage: DEMO_GROUNDING[q.id]?.page ?? 1,
  sourceSection: DEMO_GROUNDING[q.id]?.section ?? 'Tài liệu gốc',
  conceptStage: DEMO_CONCEPT_META[q.id]?.stage,
  conceptTakeawayLatex: DEMO_CONCEPT_META[q.id]?.takeaway,
}));

export async function ensureDemoDataSeeded(): Promise<{
  seeded: boolean;
  questionCount: number;
}> {
  if (inFlightSeed) {
    return inFlightSeed;
  }

  inFlightSeed = (async () => {
    await ensureUserStats();
    const docCount = await db.documents.count();
    const questionCount = await db.questions.count();

    if (docCount > 0 && questionCount > 0) {
      // Nâng cấp nhẹ sourcePage/sourceSection và conceptStage/conceptTakeawayLatex cho người dùng đã seed bộ Demo cũ
      const q1 = await db.questions.get('q-demo-01');
      if (
        q1 &&
        (q1.sourcePage === undefined || q1.conceptTakeawayLatex === undefined)
      ) {
        await Promise.all(
          DEMO_QUESTIONS.map((dq) =>
            db.questions
              .where('id')
              .equals(dq.id)
              .modify((rec) => {
                if (rec.sourcePage === undefined) {
                  rec.sourcePage = dq.sourcePage;
                  rec.sourceSection = dq.sourceSection;
                }
                if (!rec.manuallyEdited) {
                  if (rec.conceptStage === undefined) {
                    rec.conceptStage = dq.conceptStage;
                  }
                  if (rec.conceptTakeawayLatex === undefined) {
                    rec.conceptTakeawayLatex = dq.conceptTakeawayLatex;
                  }
                }
              })
          )
        );
      }
      return { seeded: false, questionCount };
    }

    await db.transaction(
      'rw',
      [db.documents, db.topics, db.questions],
      async () => {
        await db.documents.bulkPut(DEMO_DOCUMENTS);
        await db.topics.bulkPut(DEMO_TOPICS);
        await db.questions.bulkPut(DEMO_QUESTIONS);
      }
    );

    return { seeded: true, questionCount: DEMO_QUESTIONS.length };
  })();

  try {
    return await inFlightSeed;
  } finally {
    inFlightSeed = null;
  }
}

export async function resetDemoData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.documents, db.topics, db.questions, db.userStats],
    async () => {
      await db.documents.bulkPut(DEMO_DOCUMENTS);
      await db.topics.bulkPut(DEMO_TOPICS);
      await db.questions.bulkPut(DEMO_QUESTIONS);
    }
  );
  await ensureUserStats();
}
