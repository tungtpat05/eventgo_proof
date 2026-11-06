export interface Evidence {
  id: string;
  submissionId: string;
  roundNumber?: number;
  imageUrl: string;
  thumbnailUrl?: string | null;
  cloudinaryPublicId: string;
  fileSizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
  uploadedBy?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationAccuracy?: number | null;
  capturedAt?: Date | null;
  createdAt: Date;
}
