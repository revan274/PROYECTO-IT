export const ATTACHMENT_MIME_TYPES: Readonly<Record<string, string>>;
export const ATTACHMENT_EXTENSIONS: readonly string[];
export const ATTACHMENT_ACCEPT: string;
export const ATTACHMENT_TYPE_ERROR: string;
export function getAttachmentExtension(fileName: unknown): string;
export function isAllowedAttachmentName(fileName: unknown): boolean;
