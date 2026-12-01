export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  rating: number;
  feedback: string;
  initial: string;
  imageUrl: string;
  videoDuration: string;
  hasVideo: boolean;
  videoUrl?: string;
  linkedinUrl: string;
}

export const TESTIMONIAL_ITEMS: TestimonialItem[] = [];
