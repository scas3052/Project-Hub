import {
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  type LucideIcon,
} from 'lucide-react';

const GROUPS: [LucideIcon, string, string[]][] = [
  [FileArchive, 'archive', ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz']],
  [Presentation, 'slides', ['ppt', 'pptx', 'key', 'odp']],
  [FileSpreadsheet, 'sheet', ['xls', 'xlsx', 'csv', 'tsv', 'ods']],
  [FileImage, 'image', ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico', 'avif']],
  [FileVideo, 'video', ['mp4', 'mov', 'webm', 'avi', 'mkv']],
  [FileAudio, 'audio', ['mp3', 'wav', 'ogg', 'm4a', 'flac']],
  [FileText, 'doc', ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt']],
  [
    FileCode,
    'code',
    ['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'cs', 'go', 'rs', 'rb', 'php', 'kt', 'swift', 'html', 'css',
      'scss', 'json', 'yaml', 'yml', 'xml', 'sql', 'sh', 'ps1', 'ipynb', 'r', 'dart', 'toml', 'ini', 'vue', 'svelte'],
  ],
];

export function fileKind(name: string): { Icon: LucideIcon; kind: string } {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  for (const [Icon, kind, exts] of GROUPS) if (exts.includes(ext)) return { Icon, kind };
  return { Icon: File, kind: 'file' };
}

export function FileIcon({ name, size = 18 }: { name: string; size?: number }) {
  const { Icon, kind } = fileKind(name);
  return (
    <span className={`file-icon kind-${kind}`} aria-hidden>
      <Icon size={size} />
    </span>
  );
}
