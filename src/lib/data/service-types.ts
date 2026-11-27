import type { z } from "zod";
import type {
  quizSubmissionSchema,
  reviewSubmissionSchema,
  sessionUpsertSchema,
  wordInputSchema,
  wordUpdateSchema,
} from "@/lib/validation/schemas";

export type WordInput = z.infer<typeof wordInputSchema>;
export type WordUpdateInput = z.infer<typeof wordUpdateSchema>;
export type ReviewSubmissionInput = z.infer<typeof reviewSubmissionSchema>;
export type QuizSubmissionInput = z.infer<typeof quizSubmissionSchema>;
export type SessionUpsertInput = z.infer<typeof sessionUpsertSchema>;
