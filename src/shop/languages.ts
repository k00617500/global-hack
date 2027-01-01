/** Every ISO 639-1 language for the profile, and the menu words in the ones that are translated. */
const CODES = 'aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fil fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu ceb'.split(' ');

const named = (code: string) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code; } catch { return code; } };
export const LANGUAGES: readonly string[] = [...new Set(CODES.map(named).filter((n) => n.length > 3 || /^[A-Z]/.test(n)))].sort((a, b) => a.localeCompare(b, 'en'));

// The order of every list below.
const KEYS = ['Today', 'Orders', 'Shop', 'Progress', 'Press', 'Inventory', 'Ask', 'Overview', 'Notifications', 'How it works', 'New order', 'All orders', 'Order', 'Messages', 'Till', 'Products', 'Press plan', 'Press team', 'Results', 'Decisions', 'What it learned', 'Research', 'Settings', 'Search', 'What’s new', 'Ask Klərvoians'];
const TABLE: Readonly<Record<string, string>> = {
  Filipino: 'Ngayon|Mga order|Tindahan|Pag-unlad|Imprenta|Imbentaryo|Magtanong|Buod|Mga abiso|Paano gumagana|Bagong order|Lahat ng order|Order|Mga mensahe|Kaha|Mga produkto|Plano ng imprenta|Koponan|Mga resulta|Mga desisyon|Mga natutunan|Pananaliksik|Mga setting|Maghanap|Ano ang bago|Magtanong kay Klərvoians',
  Spanish: 'Hoy|Pedidos|Tienda|Avance|Prensa|Inventario|Preguntar|Resumen|Avisos|Cómo funciona|Nuevo pedido|Todos los pedidos|Pedido|Mensajes|Caja|Productos|Plan de prensa|Equipo de prensa|Resultados|Decisiones|Lo aprendido|Investigación|Ajustes|Buscar|Novedades|Preguntar a Klərvoians',
  French: 'Aujourd’hui|Commandes|Boutique|Progrès|Presse|Stock|Demander|Aperçu|Notifications|Fonctionnement|Nouvelle commande|Toutes les commandes|Commande|Messages|Caisse|Produits|Plan de presse|Équipe de presse|Résultats|Décisions|Appris|Recherche|Réglages|Rechercher|Nouveautés|Demander à Klərvoians',
  German: 'Heute|Aufträge|Laden|Fortschritt|Druck|Lager|Fragen|Übersicht|Mitteilungen|So funktioniert es|Neuer Auftrag|Alle Aufträge|Auftrag|Nachrichten|Kasse|Produkte|Druckplan|Druckteam|Ergebnisse|Entscheidungen|Gelernt|Forschung|Einstellungen|Suchen|Neues|Frag Klərvoians',
  Swedish: 'Idag|Ordrar|Butik|Framsteg|Tryck|Lager|Fråga|Översikt|Aviseringar|Så fungerar det|Ny order|Alla ordrar|Order|Meddelanden|Kassa|Produkter|Tryckplan|Tryckteam|Resultat|Beslut|Lärdomar|Forskning|Inställningar|Sök|Nyheter|Fråga Klərvoians',
  Portuguese: 'Hoje|Pedidos|Loja|Progresso|Prensa|Estoque|Perguntar|Visão geral|Notificações|Como funciona|Novo pedido|Todos os pedidos|Pedido|Mensagens|Caixa|Produtos|Plano de impressão|Equipe de impressão|Resultados|Decisões|Aprendizados|Pesquisa|Configurações|Buscar|Novidades|Perguntar ao Klərvoians',
  Italian: 'Oggi|Ordini|Negozio|Progressi|Stampa|Magazzino|Chiedi|Panoramica|Notifiche|Come funziona|Nuovo ordine|Tutti gli ordini|Ordine|Messaggi|Cassa|Prodotti|Piano di stampa|Squadra di stampa|Risultati|Decisioni|Cosa ha imparato|Ricerca|Impostazioni|Cerca|Novità|Chiedi a Klərvoians',
  Indonesian: 'Hari ini|Pesanan|Toko|Kemajuan|Cetak|Inventaris|Tanya|Ringkasan|Notifikasi|Cara kerja|Pesanan baru|Semua pesanan|Pesanan|Pesan|Kasir|Produk|Rencana cetak|Tim cetak|Hasil|Keputusan|Yang dipelajari|Riset|Pengaturan|Cari|Yang baru|Tanya Klərvoians',
  Vietnamese: 'Hôm nay|Đơn hàng|Cửa hàng|Tiến độ|In|Kho|Hỏi|Tổng quan|Thông báo|Cách hoạt động|Đơn mới|Tất cả đơn|Đơn hàng|Tin nhắn|Thu ngân|Sản phẩm|Kế hoạch in|Đội in|Kết quả|Quyết định|Đã học|Nghiên cứu|Cài đặt|Tìm kiếm|Có gì mới|Hỏi Klərvoians',
  Japanese: '今日|注文|ショップ|進捗|印刷|在庫|質問|概要|通知|使い方|新規注文|すべての注文|注文|メッセージ|レジ|商品|印刷計画|印刷チーム|結果|判断|学んだこと|研究|設定|検索|新着|質問: Klərvoians',
  Chinese: '今天|订单|店铺|进展|印刷|库存|提问|概览|通知|工作原理|新订单|全部订单|订单|消息|收银|产品|印刷计划|印刷团队|结果|决策|学到的内容|研究|设置|搜索|最新动态|询问 Klərvoians',
  Korean: '오늘|주문|매장|진행|인쇄|재고|질문|개요|알림|작동 방식|새 주문|모든 주문|주문|메시지|계산대|상품|인쇄 계획|인쇄 팀|결과|결정|학습 내용|연구|설정|검색|새 소식|질문: Klərvoians',
  Hindi: 'आज|ऑर्डर|दुकान|प्रगति|प्रेस|भंडार|पूछें|सारांश|सूचनाएँ|यह कैसे काम करता है|नया ऑर्डर|सभी ऑर्डर|ऑर्डर|संदेश|गल्ला|उत्पाद|प्रेस योजना|प्रेस टीम|परिणाम|निर्णय|क्या सीखा|शोध|सेटिंग|खोजें|नया क्या है|पूछें: Klərvoians',
  Arabic: 'اليوم|الطلبات|المتجر|التقدم|المطبعة|المخزون|اسأل|نظرة عامة|الإشعارات|كيف يعمل|طلب جديد|كل الطلبات|طلب|الرسائل|الصندوق|المنتجات|خطة الطباعة|فريق المطبعة|النتائج|القرارات|ما تعلمه|الأبحاث|الإعدادات|بحث|الجديد|اسأل Klərvoians',
};
export const translated = (language: string | undefined) => !language || language === 'English' || Object.hasOwn(TABLE, language);
/** A menu word in the person's language, or in English where there is no translation. */
export function words(language: string | undefined): (english: string) => string {
  // Own keys only: a restored backup could name "constructor".
  const list = language && Object.hasOwn(TABLE, language) ? TABLE[language]!.split('|') : undefined;
  return (english) => list?.[KEYS.indexOf(english)] ?? english;
}
