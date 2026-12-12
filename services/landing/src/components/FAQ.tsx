import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';

const questions = [
  {
    title: 'Do I have to replace my existing form?',
    answer: 'Keep the form you already built. Connect its submit handler to your Inbounce endpoint using the JavaScript example in the dashboard.',
  },
  {
    title: 'Which field types are supported?',
    answer: 'A form can accept text, email addresses, numbers, booleans, URLs, and dates. You can make fields required, enforce uniqueness, or group fields that must be unique together.',
  },
  {
    title: 'How can I prevent duplicate submissions?',
    answer: 'Send a unique idempotency key with each new submission and reuse that key for retries. You can also enforce uniqueness on any field, such as an email address.',
  },
  {
    title: 'Can I take my submissions with me?',
    answer: 'Yes. Export your inbox to CSV, including any active date or field filters.',
  },
];

export default function FAQ() {
  return (
    <Accordion type="single" collapsible className="border-t">
      {questions.map(({ title, answer }, index) => <AccordionItem key={title} value={String(index)}>
        <AccordionTrigger>{title}</AccordionTrigger><AccordionContent>{answer}</AccordionContent>
      </AccordionItem>)}
    </Accordion>
  );
}
