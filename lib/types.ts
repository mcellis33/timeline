export interface Category {
  id: string;
  name: string;
}

export interface LifeEvent {
  id: string;
  date: string;
  label: string;
  priority: number;
  categoryId: string;
}

export interface TimelineTrack {
  id: string;
  name: string;
  categoryIds: string[]; // empty = show all categories
}

export interface TimelineData {
  birthDate: string;
  deathDate: string;
  events: LifeEvent[];
  categories: Category[];
  tracks: TimelineTrack[];
}
