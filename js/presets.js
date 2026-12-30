// MotoCare – Cấu hình mẫu xe máy Việt Nam, lịch bảo dưỡng mặc định & danh mục

export const BIKE_TYPES = [
  { id: 'underbone', label: 'Xe số', sub: 'Future, Wave, Sirius...', defaultTank: 4.6, defaultModel: 'Honda Future 125 FI' },
  { id: 'scooter', label: 'Xe tay ga', sub: 'Vision, Air Blade, SH...', defaultTank: 5.5, defaultModel: 'Honda Air Blade 125' },
  { id: 'manual', label: 'Xe côn tay', sub: 'Winner X, Exciter...', defaultTank: 4.5, defaultModel: 'Honda Winner X' },
];

export const BIKE_BRANDS = ['Honda', 'Yamaha', 'Suzuki', 'SYM', 'Piaggio / Vespa', 'VinFast', 'Kawasaki', 'Khác'];

export const BIKE_COLORS = [
  { id: 'black', name: 'Đen nhám', hex: '#2c2c2e' },
  { id: 'white', name: 'Trắng ngọc', hex: '#f2f2f7' },
  { id: 'red', name: 'Đỏ đô', hex: '#d92626' },
  { id: 'blue', name: 'Xanh đậm', hex: '#1d4ed8' },
  { id: 'silver', name: 'Bạc xám', hex: '#8e8e93' },
  { id: 'green', name: 'Xanh rêu', hex: '#15803d' },
  { id: 'brown', name: 'Nâu đồng', hex: '#92400e' },
  { id: 'amber', name: 'Vàng cam', hex: '#ff9f0a' },
];

/** Gợi ý nhanh khi người dùng muốn điền mẫu chuẩn cho Honda Future 125 FI */
export const SAMPLE_FUTURE = {
  brand: 'Honda',
  name: 'Honda Future 125 FI',
  type: 'underbone',
  color: '#1d4ed8',
  colorName: 'Xanh đậm',
  tankSize: 4.6,
  defaultFuelId: 'e10_95iii',
  region: 1,
};

/** Dữ liệu giá xăng dự phòng (chỉ dùng nếu chưa tải được fuel-prices.json) */
export const FALLBACK_FUEL_PRICES = {
  schema: 1,
  region: 'Vùng 1 (Hà Nội, TP.HCM...)',
  unit: 'VND/lít',
  source: 'Dữ liệu dự phòng (Petrolimex)',
  sourceUrl: 'https://www.petrolimex.com.vn/',
  effectiveText: '08:00 24/12/2026',
  updatedAt: '2026-12-24T08:00:00.000Z',
  checkedAt: '2026-12-24T08:00:00.000Z',
  products: [
    { id: 'e10_95v', name: 'Xăng E10 RON 95-V', short: 'E10 RON 95-V', zone1: 20930, zone2: 21340, prevZone1: 20340, change: 590 },
    { id: 'e10_95iii', name: 'Xăng E10 RON 95-III', short: 'E10 RON 95-III', zone1: 18630, zone2: 19000, prevZone1: 18040, change: 590 },
    { id: 'e5_92', name: 'Xăng E5 RON 92-II', short: 'E5 RON 92-II', zone1: 17900, zone2: 18250, prevZone1: 17340, change: 560 },
  ],
  history: [],
};

/**
 * Tạo danh sách mốc bảo dưỡng chuẩn theo loại xe (xe số / xe tay ga / xe côn tay).
 * Chuẩn Việt Nam – đặc biệt chi tiết cho xe số như Honda Future 125 FI.
 */
export function buildDefaultMaintenance(bikeType = 'underbone', startOdo = 0, startDate = new Date().toISOString()) {
  const isNewBike = startOdo < 500;
  const common = [
    ...(isNewBike ? [{
      key: 'rodai',
      name: 'Thay nhớt rô-đai lần đầu',
      icon: 'droplet',
      category: 'Động cơ',
      intervalKm: Math.max(500 - startOdo, 500),
      intervalDays: 45,
      warnKm: 100,
      warnDays: 7,
      oneTime: true,
      note: 'Xe mới mua nên thay nhớt đầu ở mốc 500 km để xả mạt kim loại.',
    }] : []),
    {
      key: 'engine_oil',
      name: 'Thay nhớt máy',
      icon: 'droplet',
      category: 'Động cơ',
      intervalKm: 1500,
      intervalDays: 90,
      warnKm: 200,
      warnDays: 10,
      note: 'Định kỳ 1.500 – 2.000 km hoặc 3 tháng (chọn loại phù hợp xe).',
    },
    {
      key: 'wash',
      name: 'Rửa xe định kỳ',
      icon: 'sparkle',
      category: 'Chăm sóc',
      intervalKm: null,
      intervalDays: 30,
      warnKm: null,
      warnDays: 3,
      note: 'Giữ sạch bùn đất, tránh rỉ sét khung sườn và nhông sên.',
    },
    {
      key: 'tire_pressure',
      name: 'Bơm & kiểm tra áp suất lốp',
      icon: 'tire',
      category: 'An toàn',
      intervalKm: null,
      intervalDays: 14,
      warnKm: null,
      warnDays: 2,
      note: 'Lốp đủ hơi giúp xe chạy nhẹ, tiết kiệm xăng và bám đường tốt.',
    },
    {
      key: 'insurance',
      name: 'Gia hạn Bảo hiểm xe máy (TNDS)',
      icon: 'shield',
      category: 'Pháp lý',
      intervalKm: null,
      intervalDays: 365,
      warnKm: null,
      warnDays: 20,
      note: 'Bảo hiểm bắt buộc 1 năm. Tự động đồng bộ khi nhập ngày hết hạn trong Két giấy tờ.',
    },
    {
      key: 'air_filter',
      name: 'Kiểm tra / thay lọc gió',
      icon: 'wind',
      category: 'Động cơ',
      intervalKm: 12000,
      intervalDays: 365,
      warnKm: 1000,
      warnDays: 30,
      note: 'Lọc gió bẩn làm xe hao xăng, yếu máy (đường Hà Nội bụi nên kiểm tra mỗi 6.000 km).',
    },
    {
      key: 'spark_plug',
      name: 'Kiểm tra / thay bugi',
      icon: 'bolt',
      category: 'Động cơ',
      intervalKm: 8000,
      intervalDays: 365,
      warnKm: 800,
      warnDays: 30,
      note: 'Giúp đánh lửa đều, đề nhạy và tiết kiệm xăng.',
    },
    {
      key: 'brake_pad',
      name: 'Kiểm tra má phanh (bố thắng)',
      icon: 'alert',
      category: 'An toàn',
      intervalKm: 10000,
      intervalDays: 365,
      warnKm: 1000,
      warnDays: 30,
      note: 'Kiểm tra độ mòn má phanh trước/sau và dầu phanh đĩa.',
    },
    {
      key: 'tire_replace',
      name: 'Kiểm tra độ mòn / thay lốp',
      icon: 'tire',
      category: 'An toàn',
      intervalKm: 15000,
      intervalDays: 730,
      warnKm: 1500,
      warnDays: 30,
      note: 'Thay khi gai lốp mòn tới vạch báo mòn hoặc cao su bị nứt.',
    },
    {
      key: 'battery',
      name: 'Kiểm tra bình ắc quy',
      icon: 'bolt',
      category: 'Điện',
      intervalKm: null,
      intervalDays: 730,
      warnKm: null,
      warnDays: 30,
      note: 'Tuổi thọ trung bình 2 năm; kiểm tra nếu đề yếu hoặc đèn mờ.',
    },
  ];

  const byType = {
    underbone: [
      {
        key: 'chain_lube',
        name: 'Vệ sinh, tăng & dưỡng sên',
        icon: 'chain',
        category: 'Truyền động',
        intervalKm: 1000,
        intervalDays: 30,
        warnKm: 150,
        warnDays: 5,
        note: 'Xe số nên kiểm tra độ chùng xích và tra dầu định kỳ để xe chạy êm.',
      },
      {
        key: 'sprocket_set',
        name: 'Thay bộ nhông sên dĩa',
        icon: 'chain',
        category: 'Truyền động',
        intervalKm: 15000,
        intervalDays: 730,
        warnKm: 1500,
        warnDays: 30,
        note: 'Thay cả bộ khi nhông mòn nhọn hoặc sên giãn hết nấc tăng.',
      },
    ],
    scooter: [
      {
        key: 'gear_oil',
        name: 'Thay nhớt láp (nhớt hộp số)',
        icon: 'droplet',
        category: 'Truyền động',
        intervalKm: 4500,
        intervalDays: 180,
        warnKm: 500,
        warnDays: 15,
        note: 'Cứ khoảng 3 lần thay nhớt máy thì thay 1 lần nhớt láp.',
      },
      {
        key: 'cvt_belt',
        name: 'Vệ sinh nồi & kiểm tra dây curoa',
        icon: 'wrench',
        category: 'Truyền động',
        intervalKm: 8000,
        intervalDays: 240,
        warnKm: 800,
        warnDays: 20,
        note: 'Giảm rung đầu xe tay ga; thay dây curoa ở mốc 20.000 – 24.000 km.',
      },
      {
        key: 'coolant',
        name: 'Kiểm tra / thay nước làm mát',
        icon: 'droplet',
        category: 'Động cơ',
        intervalKm: 12000,
        intervalDays: 365,
        warnKm: 1000,
        warnDays: 30,
        note: 'Châm thêm hoặc thay mới để động cơ không bị quá nhiệt.',
      },
    ],
    manual: [
      {
        key: 'chain_lube',
        name: 'Vệ sinh & xịt dưỡng sên',
        icon: 'chain',
        category: 'Truyền động',
        intervalKm: 500,
        intervalDays: 14,
        warnKm: 100,
        warnDays: 3,
        note: 'Sên trần xe côn tay bám bụi nhanh, nên vệ sinh và xịt dưỡng thường xuyên.',
      },
      {
        key: 'oil_filter',
        name: 'Thay lọc nhớt động cơ',
        icon: 'droplet',
        category: 'Động cơ',
        intervalKm: 3000,
        intervalDays: 180,
        warnKm: 300,
        warnDays: 15,
        note: 'Cứ 2 lần thay nhớt máy thay 1 lần lọc nhớt (nếu xe có lọc rời).',
      },
      {
        key: 'sprocket_set',
        name: 'Thay bộ nhông sên dĩa',
        icon: 'chain',
        category: 'Truyền động',
        intervalKm: 15000,
        intervalDays: 730,
        warnKm: 1500,
        warnDays: 30,
        note: 'Kiểm tra răng nhông và độ giãn sên.',
      },
      {
        key: 'coolant',
        name: 'Kiểm tra / thay nước làm mát',
        icon: 'droplet',
        category: 'Động cơ',
        intervalKm: 12000,
        intervalDays: 365,
        warnKm: 1000,
        warnDays: 30,
        note: 'Giữ nhiệt độ máy ổn định khi đi xa hoặc kẹt xe.',
      },
    ],
  };

  // Ghép danh sách theo thứ tự ưu tiên hiển thị
  const extra = byType[bikeType] || byType.underbone;
  const list = [
    ...common.slice(0, isNewBike ? 4 : 3), // rô-đai, nhớt máy, rửa xe, bơm lốp
    ...extra,
    ...common.slice(isNewBike ? 4 : 3),
  ];

  return list.map((m) => ({
    ...m,
    lastKm: startOdo,
    lastDate: startDate,
    dueDateOverride: null,
    enabled: true,
    isCustom: false,
  }));
}

export const DOC_CATEGORIES = [
  { id: 'registration', title: 'Cà vẹt (Đăng ký xe)', sub: 'Mặt trước & mặt sau', icon: 'card', color: 'c-orange', hasExpiry: false },
  { id: 'license', title: 'Bằng lái xe', sub: 'Hạng A1 / A2', icon: 'card', color: 'c-blue', hasExpiry: false },
  { id: 'insurance', title: 'Bảo hiểm TNDS', sub: 'Tự nhắc khi sắp hết hạn', icon: 'shield', color: 'c-green', hasExpiry: true },
  { id: 'warranty', title: 'Hóa đơn & Bảo hành', sub: 'Sổ bảo hành, giấy mua xe', icon: 'file', color: 'c-teal', hasExpiry: true },
  { id: 'vin_photos', title: 'Số khung – Số máy', sub: 'Ảnh chụp gốc & ngoại hình xe', icon: 'camera', color: 'c-gray', hasExpiry: false },
  { id: 'other', title: 'Giấy tờ khác', sub: 'CCCD, thẻ gửi xe...', icon: 'file', color: 'c-indigo', hasExpiry: false },
];

export const EXPENSE_CATEGORIES = [
  { id: 'wash', label: 'Rửa xe & chăm sóc', icon: 'sparkle', color: '#40c8e0' },
  { id: 'parking', label: 'Gửi xe / Phí đường', icon: 'tag', color: '#0a84ff' },
  { id: 'accessory', label: 'Phụ kiện & đồ chơi', icon: 'wrench', color: '#ff375f' },
  { id: 'insurance', label: 'Bảo hiểm & giấy tờ', icon: 'shield', color: '#30d158' },
  { id: 'other', label: 'Chi phí khác', icon: 'card', color: '#8e8e93' },
];

export const CONTACT_TYPES = [
  { id: 'repair', label: 'Tiệm sửa xe / HEAD', color: 'c-orange' },
  { id: 'wash', label: 'Tiệm rửa xe', color: 'c-teal' },
  { id: 'rescue', label: 'Cứu hộ xe máy', color: 'c-red' },
  { id: 'parts', label: 'Phụ tùng / Lốp', color: 'c-blue' },
];
