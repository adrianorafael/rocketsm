/**
 * Ícone da Lucide pelo nome do Figma (`icone/<nome-no-lucide>`, handoff
 * seção 5), com o tamanho e o traço de `fundamentos-e-tokens.md` seção 12:
 * 16 px com traço 1,5, 20 px com 1,75 e 24 px com 2. Decorativo por padrão
 * (`aria-hidden`); o texto ao lado diz o que é. lucide-react 1.89.0 (ISC).
 */
import {
  Ban, Bell, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, CircleAlert, CircleCheck, CircleDot,
  CirclePause, CirclePlay, CircleX, Clock, Copy, Ellipsis, FolderOpen, Inbox, Info, KeyRound, Laptop, LoaderCircle, Lock, LockOpen, LogOut, Mail, Menu,
  MessageSquare, Monitor, Package, RefreshCw, Rss, Search, Send, Settings, ShieldCheck, ShoppingCart, ThumbsDown, Ticket,
  TriangleAlert, UserCheck, Users, Wifi, Wrench, X, type LucideIcon,
} from 'lucide-react';

const ICONES = {
  ban: Ban, bell: Bell, 'book-open': BookOpen, check: Check, 'chevron-down': ChevronDown, 'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight, 'chevron-up': ChevronUp, circle: Circle, 'circle-alert': CircleAlert, 'circle-check': CircleCheck,
  'circle-dot': CircleDot, 'circle-pause': CirclePause, 'circle-play': CirclePlay, 'circle-x': CircleX, clock: Clock, copy: Copy, ellipsis: Ellipsis,
  'folder-open': FolderOpen, inbox: Inbox, info: Info, 'key-round': KeyRound, laptop: Laptop, 'loader-circle': LoaderCircle,
  lock: Lock, 'lock-open': LockOpen, 'log-out': LogOut, mail: Mail, menu: Menu, 'message-square': MessageSquare, monitor: Monitor, package: Package,
  'refresh-cw': RefreshCw, rss: Rss, search: Search, send: Send, settings: Settings, 'shield-check': ShieldCheck,
  'shopping-cart': ShoppingCart, 'thumbs-down': ThumbsDown, ticket: Ticket, 'triangle-alert': TriangleAlert,
  'user-check': UserCheck, users: Users, wifi: Wifi, wrench: Wrench, x: X,
} satisfies Record<string, LucideIcon>;

export type NomeDoIcone = keyof typeof ICONES;

const TRACO = { 16: 1.5, 20: 1.75, 24: 2 } as const;

/** Nome vindo do banco (ícone da categoria): o desconhecido vira `inbox`. */
export function iconeConhecido(nome: string | null | undefined): NomeDoIcone {
  return nome && Object.hasOwn(ICONES, nome) ? (nome as NomeDoIcone) : 'inbox';
}

export function Icone({ nome, tamanho = 20, className }: { nome: NomeDoIcone; tamanho?: 16 | 20 | 24; className?: string }) {
  const Componente = ICONES[nome];
  return <Componente size={tamanho} strokeWidth={TRACO[tamanho]} aria-hidden="true" focusable="false" className={['flex-none', className].filter(Boolean).join(' ')} />;
}
