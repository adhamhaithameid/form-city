/**
 * Three questions with a group for each answer. An agent wrote the answers and the groups on 2026-12-23. A person must
 * read the groups before the score counts as "human" agreement. No answer comes from a real survey.
 */
export interface Labelled {
  question: string;
  /** Group name to its answers. */
  groups: Record<string, string[]>;
}
export const SET: Labelled[] = [
  {
    question: 'What should we improve in the cafe?',
    groups: {
      wifi: ['The wifi drops every ten minutes', 'Internet is too slow to work', 'wifi password changes too often', 'I cannot join a video call here', 'Better connection upstairs please', 'the network is down on Mondays'],
      waiting: ['The queue at noon is endless', 'I waited 20 minutes for a tea', 'Open a second till', 'Let me order ahead on my phone', 'Service is slow in the morning', 'too long to get my order'],
      seats: ['There are never free tables', 'More seats outside', 'The chairs hurt my back', 'Need bigger tables for groups', 'Add some sofas', 'no place to sit after 5'],
      price: ['Coffee is too expensive for students', 'A student discount would help', 'Prices went up again', 'cheaper sandwiches', 'Four pounds for a cookie is a lot', 'please do a loyalty card'],
      noise: ['The music is too loud', 'I cannot hear my friends', 'Make a quiet corner for study', 'the grinder is so noisy', 'turn the volume down', 'Too much noise for reading']
    }
  },
  {
    question: 'ما الذي نحتاج إلى تحسينه في النادي؟',
    groups: {
      time: ['مواعيد الاجتماعات غير مناسبة', 'الاجتماع يتعارض مع المحاضرات', 'نحتاج مواعيد في المساء', 'الوقت متأخر جدا', 'غيروا يوم اللقاء'],
      topics: ['نريد ورش عمل عن البرمجة', 'مواضيع أكثر تنوعا', 'ورش عملية وليس كلاما نظريا', 'محتوى متقدم أكثر', 'دورات عن التصميم'],
      news: ['لا أعرف متى تكون الفعاليات', 'الإعلانات تصل متأخرة', 'أرسلوا رسالة قبل اللقاء', 'لا يوجد جدول واضح', 'نحتاج صفحة للأخبار'],
      place: ['القاعة صغيرة جدا', 'المكان بعيد', 'التكييف لا يعمل', 'نحتاج قاعة فيها أجهزة', 'لا توجد مقاعد كافية']
    }
  },
  {
    question: 'Why did you join the workshop?',
    groups: {
      job: ['I need it for my new job', 'To get a promotion', 'my manager asked me to', 'Looking for work in this field', 'It helps my career'],
      learn: ['I wanted to learn the basics', 'curious about the subject', 'To understand how it works', 'I like to learn new things', 'to fill gaps in my knowledge'],
      people: ['To meet people like me', 'My friends were going', 'networking', 'to find a team for my project', 'I know the speaker'],
      project: ['I am building an app and got stuck', 'For my final year project', 'to finish my thesis', 'I have a startup idea to test', 'My website needs it']
    }
  }
];
