// Panduan visual berdasarkan WMO International Cloud Atlas, bagian 2.2.
// “Vertikal” mengelompokkan bentuk pertumbuhan, bukan lapisan ketinggian keempat.
export type Cloud = {
  name: string;
  level: "Tinggi" | "Menengah" | "Rendah" | "Vertikal";
  description: string;
  features: string[];
  detail: string;
};

export const catalog: Cloud[] = [
  {
    name: "Cumulus",
    level: "Vertikal",
    description: "Gumpalan putih dengan dasar rata dan puncak seperti kembang kol.",
    features: ["Tepi gumpalan tegas", "Dasar lebih gelap dan hampir datar", "Puncak membulat"],
    detail: "Dasarnya biasanya rendah. Saat tumbuh ke atas, tonjolan putih di puncaknya masih tampak jelas. Jika puncak mulai berserat dan melebar, bandingkan dengan Cumulonimbus.",
  },
  {
    name: "Cirrus",
    level: "Tinggi",
    description: "Untaian putih halus seperti sapuan kuas di langit.",
    features: ["Serat tipis memanjang", "Warna putih berkilau", "Untaian terpisah"],
    detail: "Perhatikan ruang di antara seratnya. Pada Cirrus, tiap sapuan masih bisa dibedakan. Jika serat menyatu menjadi selaput luas, bandingkan dengan Cirrostratus.",
  },
  {
    name: "Altocumulus",
    level: "Menengah",
    description: "Deretan gumpalan putih keabu-abuan dengan sisi yang teduh.",
    features: ["Gumpalan bulat atau bergulung", "Bayangan di sebagian gumpalan", "Pola sering berulang"],
    detail: "Dalam pandangan luas, gumpalannya biasanya tampak lebih besar daripada butiran Cirrocumulus. Perbedaan terang dan gelap membantu saat ukuran sulit dinilai dari foto.",
  },
  {
    name: "Stratocumulus",
    level: "Rendah",
    description: "Gulungan lebar yang merapat membentuk lapisan rendah.",
    features: ["Bongkahan besar berdampingan", "Bagian bawah berbayang", "Tekstur bergelombang"],
    detail: "Coba ikuti batas tiap gulungan. Meski sebagian menyatu, bentuk gumpalannya masih terlihat. Pada Stratus, bagian bawah awan cenderung lebih rata.",
  },
  {
    name: "Cumulonimbus",
    level: "Vertikal",
    description: "Menara awan besar yang puncaknya sering melebar seperti landasan.",
    features: ["Menjulang dari dasar yang gelap", "Puncak halus atau berserat", "Bagian atas dapat melebar mendatar"],
    detail: "Dasarnya biasanya rendah dan puncaknya bisa mencapai lapisan tinggi. Jika foto hanya memperlihatkan dasar awan, bentuk menaranya sulit dibedakan dari awan gelap lain.",
  },
  {
    name: "Cirrocumulus",
    level: "Tinggi",
    description: "Butiran putih kecil yang tersusun seperti riak air.",
    features: ["Butiran sangat kecil", "Pola berderet atau berombak", "Hampir tanpa bayangan"],
    detail: "Amati bagian langit yang luas untuk melihat pengulangan polanya. Foto yang diperbesar bisa membuat butiran ini tampak sebesar gumpalan Altocumulus.",
  },
  {
    name: "Cirrostratus",
    level: "Tinggi",
    description: "Selaput putih tipis yang masih meneruskan cahaya.",
    features: ["Hamparan tembus cahaya", "Tekstur halus atau berserat", "Kadang terlihat lingkaran cahaya"],
    detail: "Lingkaran cahaya di sekitar Bulan atau Matahari disebut halo. Halo dapat membantu mengenali Cirrostratus, tetapi bisa berada di luar bingkai foto.",
  },
  {
    name: "Altostratus",
    level: "Menengah",
    description: "Lembaran kelabu kebiruan dengan cahaya yang tampak samar.",
    features: ["Lapisan luas", "Permukaan rata atau bergaris halus", "Cahaya tampak seperti di balik kaca buram"],
    detail: "Pada bagian yang lebih tipis, cakram Matahari dapat terlihat samar dalam foto. Jika seluruh lapisan sangat tebal disertai hujan merata, bandingkan dengan Nimbostratus.",
  },
  {
    name: "Stratus",
    level: "Rendah",
    description: "Lapisan kelabu rendah yang tampak seperti kabut terangkat.",
    features: ["Dasar hampir seragam", "Sedikit tonjolan", "Kadang terpecah menjadi sobekan"],
    detail: "Garis bukit atau bangunan di kejauhan dapat membantu memperlihatkan seberapa rendah awan ini. Lapisan yang seragam mudah tertukar dengan langit kelabu jika foto terlalu sempit.",
  },
  {
    name: "Nimbostratus",
    level: "Menengah",
    description: "Selimut awan tebal dan gelap yang sering disertai hujan merata.",
    features: ["Lapisan kelabu pekat", "Batas bawah tampak kabur", "Serpihan awan rendah kadang terlihat"],
    detail: "Lapisan ini dapat membentang dari tingkat menengah ke tingkat rendah dan tinggi. Hujan yang berlangsung lama membantu membedakannya dari Altostratus, tetapi durasi hujan sulit dinilai dari satu foto.",
  },
];
