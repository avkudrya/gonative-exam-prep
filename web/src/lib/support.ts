import {z} from 'zod';
import {interfaceLocaleSchema} from './api/schemas';

/*
 * "My requests": the signed-in learner's own support tickets (MultiAdmin support desk, `api/exam/support/tickets`).
 * The same JSON as Grammar Practice. Message texts are personal data: they are shown, never logged.
 */

/** waiting: support owes an answer; answered: support replied, the learner's turn; closed: solved (writing reopens it). */
export const supportStateSchema = z.enum(['waiting', 'answered', 'closed']);

export const supportTicketSchema = z.object({
  id: z.int().positive(),
  subject: z.string().max(1000),
  state: supportStateSchema,
  created_at: z.string().max(64),
  last_message_at: z.string().max(64),
});

/** Newest activity first, at most 100, no pagination. */
export const supportTicketListSchema = z.object({tickets: z.array(supportTicketSchema).max(100)});

export const supportMessageSchema = z.object({
  id: z.int().positive(),
  from: z.enum(['me', 'support']),
  body: z.string(),
  /** Total file count, including legacy attachments that cannot be shown inline. */
  attachments: z.int().nonnegative(),
  images: z.array(z.object({id: z.int().min(1).max(9999999999), name: z.string().max(255)})).optional(),
  created_at: z.string().max(64),
});

export const supportConversationSchema = z.object({ticket: supportTicketSchema, messages: z.array(supportMessageSchema)});

export const supportSubjectMax = 160;
export const supportMessageMax = 5000;
export const supportNewMessageMin = 5;
/** Ticket ids in URLs and BFF paths. */
export const supportTicketIdPattern = /^[1-9]\d{0,9}$/;

// One line without control characters, as the backend requires; message text keeps its line breaks and tabs.
const singleLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\r\n\u0000-\u001f\u007f]+$/);
const messageText = (min: number) => z.string().trim().min(min).max(supportMessageMax)
  .refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value));

/** Exactly what the backend accepts: any other key is refused. */
export const supportNewTicketInput = z.object({
  subject: singleLine(supportSubjectMax),
  message: messageText(supportNewMessageMin),
  locale: interfaceLocaleSchema.optional(),
}).strict();

export const supportReplyInput = z.object({message: messageText(1)}).strict();

export type SupportState = z.infer<typeof supportStateSchema>;
export type SupportTicket = z.infer<typeof supportTicketSchema>;
export type SupportConversation = z.infer<typeof supportConversationSchema>;

export type SupportErrorKey = 'rateLimited' | 'invalid' | 'signedOut' | 'notFound' | 'failed';

/** A failed send, by the BFF status (its safe error codes collapse to these). */
export function supportSendError(status: number): SupportErrorKey {
  return status === 429 ? 'rateLimited' : status === 422 || status === 413 ? 'invalid'
    : status === 401 ? 'signedOut' : status === 404 ? 'notFound' : 'failed';
}
