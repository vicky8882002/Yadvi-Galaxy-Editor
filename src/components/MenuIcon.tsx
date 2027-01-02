import React from 'react';
import {
  Home,
  FileText,
  FileEdit,
  Layers,
  Eraser,
  Maximize2,
  Image,
  Images,
  Video,
  BookOpen,
  Newspaper,
  Clock,
  ShieldCheck,
  Wrench,
  Folder,
  Globe,
  Link2,
  Star,
  Sparkles,
  Zap,
  Download,
  Upload,
  Tag,
  Mail,
  Phone,
  HelpCircle,
  Info,
  Lock,
  Unlock,
  LayoutGrid,
  Settings,
  Receipt,
  MessageSquare,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Home,
  FileText,
  FileEdit,
  Layers,
  Eraser,
  Maximize2,
  Image,
  Images,
  Video,
  BookOpen,
  Newspaper,
  Clock,
  ShieldCheck,
  Wrench,
  Folder,
  Globe,
  Link2,
  Star,
  Sparkles,
  Zap,
  Download,
  Upload,
  Tag,
  Mail,
  Phone,
  HelpCircle,
  Info,
  Lock,
  Unlock,
  LayoutGrid,
  Settings,
  Receipt,
  MessageSquare,
};

export const MenuIcon: React.FC<{
  name?: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ name, className = 'w-4 h-4', style }) => {
  if (!name) return null;
  const Icon = ICON_MAP[name];
  if (!Icon) return null;
  return <Icon className={className} style={style} />;
};
