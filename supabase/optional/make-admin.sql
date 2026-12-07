-- تعيين أول مدير للمنصة. سجّل الدخول في المنصة مرة واحدة أولاً، ثم غيّر البريد أدناه وشغّل هذا في SQL Editor.
update public.profiles set role = 'admin' where email = 'YOUR-EMAIL@example.com';
-- بعدها تدير بقية الأدوار (موظف مركز، طاقم سيارة) من لوحة الإدارة داخل المنصة.
