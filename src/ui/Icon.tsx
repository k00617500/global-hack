import {
  AlignCenterHorizontal, AlignCenterVertical, ArrowLeft, ArrowRight, ArrowUp, BringToFront, Brush, Boxes, CalendarClock, ChartColumn, Check, ChevronDown, Circle, ClipboardPaste, Clock, Coffee, Compass, Copy, CreditCard, Crop, Download,
  Ellipsis, Eye, EyeOff, FileText, Flag, FlipHorizontal2, FlipVertical2, FlaskConical, Gift, Grid3x3, House, Image, Layers, Lock, LockOpen, LogIn, LogOut, Maximize, MessageCircle, Minus, MousePointer2, Package, Palette, Pause, Pencil,
  Play, Plus, Printer, QrCode, Redo2, RotateCcw, Scissors, SendToBack, Settings, Share, Shirt, ShoppingBag, ShoppingCart, Sparkles, Square, Star, Sticker, Tag, Trash2, TrendingUp, Triangle, TriangleAlert, Truck, Type, Undo2, User, Users, WandSparkles, X, Volume2, VolumeX, Bell, Search, Workflow, Lightbulb, BookOpen, RefreshCw, Inbox, PanelLeft,
  type LucideIcon,
} from 'lucide-react';

const icons = {
  home: House, plus: Plus, minus: Minus, box: Package, art: Palette, image: Image, chat: MessageCircle, press: Printer, plan: CalendarClock, stock: Boxes, till: ShoppingCart, chart: ChartColumn, progress: TrendingUp, products: Tag,
  settings: Settings, more: Ellipsis, lab: FlaskConical, login: LogIn, out: LogOut, compass: Compass, arrow: ArrowRight, back: ArrowLeft, up: ArrowUp, down: ChevronDown, check: Check, close: X, clock: Clock, alert: TriangleAlert, file: FileText,
  share: Share, save: Download, qr: QrCode, trash: Trash2, edit: Pencil, user: User, users: Users, play: Play, pause: Pause, reset: RotateCcw, spark: Sparkles, lock: Lock, unlock: LockOpen, truck: Truck,
  // The product icons carry the names of the shapes they stand for.
  poster: Image, tee: Shirt, tote: ShoppingBag, mug: Coffee, sticker: Sticker, cards: CreditCard, banner: Flag, gift: Gift,
  undo: Undo2, redo: Redo2, copy: Copy, paste: ClipboardPaste, cut: Scissors, front: BringToFront, behind: SendToBack, flipX: FlipHorizontal2, flipY: FlipVertical2, text: Type, square: Square, circle: Circle, triangle: Triangle, star: Star,
  brush: Brush, cursor: MousePointer2, crop: Crop, warp: Grid3x3, layers: Layers, eye: Eye, eyeOff: EyeOff, wand: WandSparkles, fill: Maximize, speaker: Volume2, muted: VolumeX, bell: Bell, search: Search, flow: Workflow, idea: Lightbulb, book: BookOpen, again: RefreshCw, inbox: Inbox, panel: PanelLeft, centreX: AlignCenterVertical, centreY: AlignCenterHorizontal,
} satisfies Record<string, LucideIcon>;
export type IconName = keyof typeof icons;

export const Icon = ({ name, size = 18 }: { readonly name: IconName; readonly size?: number }) => {
  const Shape = icons[name];
  return <Shape className="icon" aria-hidden="true" size={size} strokeWidth={1.7} />;
};
