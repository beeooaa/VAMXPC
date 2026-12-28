import React from 'react';
import {
  BookOpen,
  Briefcase,
  Folder,
  FolderOpen,
  Globe,
  Layers,
  Star,
  Target,
  Users,
} from 'lucide-react';

export const FOLDER_ICON_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'folder', label: '文件夹' },
  { key: 'briefcase', label: '商务项目' },
  { key: 'users', label: '客户团队' },
  { key: 'target', label: '目标推进' },
  { key: 'book-open', label: '资料学习' },
  { key: 'star', label: '重点星标' },
  { key: 'globe', label: '海外协作' },
  { key: 'layers', label: '综合归档' },
];

export const FolderIcon: React.FC<{ icon?: string; className?: string; open?: boolean }> = ({
  icon,
  className = 'w-3.5 h-3.5',
  open = false,
}) => {
  switch (icon) {
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'layers':
      return <Layers className={className} />;
    default:
      return open ? <FolderOpen className={className} /> : <Folder className={className} />;
  }
};
