export interface PhotoVariant { path: string; width: number; height: number; bytes: number; sha256: string }
export interface Photo {
  id: string; category: string; categoryLabel: string; title: string; alt: string;
  stage: string; source: string; sourceSha256: string; width: number; height: number;
  variants: PhotoVariant[];
}
export const photos: Photo[];
export const categories: Record<string, string>;
export const allocation: {
  registrySha256: string; services: Record<string, string[]>; defaultCollage: string[];
  categoryCatalog: Record<string, string[]>;
  placements: { id: string; source: string; sourceSha256: string; category: string; placement: string[]; variants: string[] }[];
};
export function galleryPhotos(category?: string): Photo[];
export function servicePhotos(category: string): Photo[];
type ImageSource = Pick<PhotoVariant, 'path' | 'width'>;
export function imageVariants<Variant extends ImageSource>(photo: {variants: Variant[]}): Variant[];
export function imageSrcset(photo: {variants: ImageSource[]}, base?: string): string;
export function wrapPhotoIndex(index: number, length: number): number;
