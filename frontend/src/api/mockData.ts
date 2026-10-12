// Тестовые данные для недели 2 (интерфейс без сервера). У всех пользователей пароль password123.

import type { Category, Comment, Ticket, User } from '../types'

export const mockUsers: (User & { password: string })[] = [
  { id: 1, email: 'admin@helpdesk.local', fullName: 'Сергей Админов', phone: '+7 900 100-00-01', role: 'admin', createdAt: '2026-09-01T08:00:00Z', password: 'password123' },
  { id: 2, email: 'user@helpdesk.local', fullName: 'Анна Петрова', phone: '+7 912 345-67-89', role: 'user', createdAt: '2026-09-03T10:15:00Z', password: 'password123' },
  { id: 3, email: 'ivanov@helpdesk.local', fullName: 'Дмитрий Иванов', phone: '+7 921 555-12-34', role: 'user', createdAt: '2026-09-05T12:40:00Z', password: 'password123' },
  { id: 4, email: 'smirnova@helpdesk.local', fullName: 'Ольга Смирнова', phone: null, role: 'user', createdAt: '2026-09-10T07:30:00Z', password: 'password123' },
  { id: 5, email: 'kozlov@helpdesk.local', fullName: 'Павел Козлов', phone: null, role: 'user', createdAt: '2026-09-15T14:05:00Z', password: 'password123' },
]

export const mockCategories: Category[] = [
  { id: 1, name: 'Техническая проблема' },
  { id: 2, name: 'Проблема с аккаунтом' },
  { id: 3, name: 'Ошибка программы' },
  { id: 4, name: 'Консультация' },
  { id: 5, name: 'Другое' },
]

export const mockTickets: Ticket[] = [
  { id: 1, userId: 2, categoryId: 1, title: 'Не печатает принтер в бухгалтерии', description: 'Принтер HP в кабинете 214 принимает задание, но ничего не печатает. На экране принтера горит жёлтый индикатор.', priority: 'high', status: 'closed', createdAt: '2026-09-20T09:14:00Z', updatedAt: '2026-09-22T11:30:00Z', closedAt: '2026-09-22T11:30:00Z' },
  { id: 2, userId: 3, categoryId: 2, title: 'Не могу войти в корпоративную почту', description: 'После отпуска при входе в почту пишет «неверный пароль», хотя пароль не менял.', priority: 'medium', status: 'closed', createdAt: '2026-09-21T08:02:00Z', updatedAt: '2026-09-21T13:45:00Z', closedAt: '2026-09-21T13:45:00Z' },
  { id: 3, userId: 2, categoryId: 3, title: '1С вылетает при формировании отчёта', description: 'При формировании оборотно-сальдовой ведомости за квартал 1С закрывается без сообщения об ошибке. За месяц отчёт строится нормально.', priority: 'critical', status: 'done', createdAt: '2026-09-22T10:20:00Z', updatedAt: '2026-09-24T16:10:00Z', closedAt: null },
  { id: 4, userId: 4, categoryId: 4, title: 'Как подключить второй монитор к ноутбуку', description: 'Выдали второй монитор, но не понимаю, каким кабелем его подключить к ноутбуку Lenovo.', priority: 'low', status: 'done', createdAt: '2026-09-23T07:45:00Z', updatedAt: '2026-09-23T09:20:00Z', closedAt: null },
  { id: 5, userId: 5, categoryId: 1, title: 'Медленно работает интернет на 3 этаже', description: 'Со вчерашнего дня на всём третьем этаже страницы открываются по минуте, видеозвонки обрываются.', priority: 'medium', status: 'in_progress', createdAt: '2026-09-25T06:55:00Z', updatedAt: '2026-09-26T10:00:00Z', closedAt: null },
  { id: 6, userId: 2, categoryId: 2, title: 'Заблокирована учётная запись после смены пароля', description: 'Сменила пароль по требованию системы, теперь при входе в Windows пишет, что учётная запись заблокирована.', priority: 'high', status: 'waiting', createdAt: '2026-09-26T08:30:00Z', updatedAt: '2026-09-26T09:15:00Z', closedAt: null },
  { id: 7, userId: 3, categoryId: 3, title: 'Ошибка при сохранении документа в CRM', description: 'При сохранении карточки клиента появляется окно «Ошибка 0x80070005», изменения не сохраняются.', priority: 'medium', status: 'in_progress', createdAt: '2026-09-28T11:10:00Z', updatedAt: '2026-09-29T08:40:00Z', closedAt: null },
  { id: 8, userId: 2, categoryId: 5, title: 'Заказать новую клавиатуру для рабочего места', description: 'На клавиатуре западают клавиши Enter и пробел. Прошу заменить.', priority: 'low', status: 'accepted', createdAt: '2026-09-30T12:00:00Z', updatedAt: '2026-10-01T07:30:00Z', closedAt: null },
  { id: 9, userId: 4, categoryId: 1, title: 'Сервер файлового хранилища недоступен', description: 'Сетевой диск S: не открывается ни у кого в отделе продаж. Работа отдела остановлена.', priority: 'critical', status: 'in_progress', createdAt: '2026-10-01T06:20:00Z', updatedAt: '2026-10-01T06:50:00Z', closedAt: null },
  { id: 10, userId: 5, categoryId: 4, title: 'Консультация по настройке VPN из дома', description: 'Планирую работать удалённо два дня в неделю. Подскажите, как настроить VPN на домашнем компьютере.', priority: 'low', status: 'waiting', createdAt: '2026-10-02T15:25:00Z', updatedAt: '2026-10-03T08:10:00Z', closedAt: null },
  { id: 11, userId: 2, categoryId: 3, title: 'Не отображаются вложения в письмах Outlook', description: 'Во входящих письмах значок скрепки есть, но сами вложения не видны и не скачиваются.', priority: 'medium', status: 'accepted', createdAt: '2026-10-03T09:05:00Z', updatedAt: '2026-10-03T10:00:00Z', closedAt: null },
  { id: 12, userId: 3, categoryId: 1, title: 'Не работает проектор в переговорной', description: 'Проектор в переговорной «Волга» включается, но показывает «Нет сигнала» с любым ноутбуком.', priority: 'high', status: 'done', createdAt: '2026-10-05T07:00:00Z', updatedAt: '2026-10-05T09:35:00Z', closedAt: null },
  { id: 13, userId: 4, categoryId: 2, title: 'Нужен доступ к общей папке отдела продаж', description: 'Перевели в отдел продаж, прошу выдать доступ на чтение и запись к папке «Продажи/Договоры».', priority: 'medium', status: 'closed', createdAt: '2026-10-06T08:15:00Z', updatedAt: '2026-10-07T10:00:00Z', closedAt: '2026-10-07T10:00:00Z' },
  { id: 14, userId: 5, categoryId: 5, title: 'Установить программу для работы с PDF', description: 'Нужна программа, чтобы редактировать и подписывать PDF-документы.', priority: 'low', status: 'new', createdAt: '2026-10-07T13:40:00Z', updatedAt: '2026-10-07T13:40:00Z', closedAt: null },
  { id: 15, userId: 2, categoryId: 1, title: 'Шумит системный блок под столом', description: 'Системный блок стал очень громко гудеть, особенно при включении. Иногда сам перезагружается.', priority: 'medium', status: 'new', createdAt: '2026-10-08T10:50:00Z', updatedAt: '2026-10-08T10:50:00Z', closedAt: null },
  { id: 16, userId: 3, categoryId: 3, title: 'Сайт компании выдаёт ошибку 500 при оформлении заказа', description: 'Клиенты звонят и жалуются: на последнем шаге оформления заказа появляется «Internal Server Error».', priority: 'critical', status: 'new', createdAt: '2026-10-09T07:05:00Z', updatedAt: '2026-10-09T07:05:00Z', closedAt: null },
  { id: 17, userId: 4, categoryId: 4, title: 'Как настроить подпись в электронной почте', description: 'Подскажите, как добавить в письма подпись с должностью и телефоном по шаблону компании.', priority: 'low', status: 'new', createdAt: '2026-10-10T11:30:00Z', updatedAt: '2026-10-10T11:30:00Z', closedAt: null },
  { id: 18, userId: 2, categoryId: 2, title: 'Не приходит код двухфакторной аутентификации', description: 'При входе в личный кабинет поставщика SMS с кодом не приходит уже третий раз подряд.', priority: 'high', status: 'new', createdAt: '2026-10-11T08:20:00Z', updatedAt: '2026-10-11T08:20:00Z', closedAt: null },
]

export const mockComments: Comment[] = [
  { id: 1, ticketId: 1, authorId: 1, body: 'Здравствуйте! Подойду в 214 кабинет после обеда, посмотрю принтер.', createdAt: '2026-09-20T10:05:00Z' },
  { id: 2, ticketId: 1, authorId: 1, body: 'Замял лист в блоке подачи, убрал. Также заменил картридж — тестовая страница печатается.', createdAt: '2026-09-22T11:20:00Z' },
  { id: 3, ticketId: 1, authorId: 2, body: 'Да, всё печатает, спасибо!', createdAt: '2026-09-22T11:28:00Z' },
  { id: 4, ticketId: 2, authorId: 1, body: 'Пароль истёк за время отпуска. Сбросил его, временный пароль отправил вам в SMS.', createdAt: '2026-09-21T12:30:00Z' },
  { id: 5, ticketId: 2, authorId: 3, body: 'Вошёл, сменил пароль. Спасибо.', createdAt: '2026-09-21T13:40:00Z' },
  { id: 6, ticketId: 3, authorId: 1, body: 'Уточните, пожалуйста, версию конфигурации 1С и за какой период строите отчёт.', createdAt: '2026-09-22T11:00:00Z' },
  { id: 7, ticketId: 3, authorId: 2, body: 'Бухгалтерия предприятия 3.0, период — 3 квартал 2026.', createdAt: '2026-09-22T11:40:00Z' },
  { id: 8, ticketId: 3, authorId: 1, body: 'Не хватало памяти на сервере 1С. Увеличили лимит, отчёт за квартал формируется. Проверьте у себя.', createdAt: '2026-09-24T16:05:00Z' },
  { id: 9, ticketId: 4, authorId: 1, body: 'У вашего ноутбука есть разъём HDMI слева. Кабель HDMI оставил у вас на столе, после подключения нажмите Win+P и выберите «Расширить».', createdAt: '2026-09-23T09:15:00Z' },
  { id: 10, ticketId: 5, authorId: 1, body: 'Приняли в работу. Проверяем коммутатор на третьем этаже.', createdAt: '2026-09-25T08:10:00Z' },
  { id: 11, ticketId: 5, authorId: 5, body: 'Сегодня стало ещё хуже, почта тоже еле грузится.', createdAt: '2026-09-26T09:30:00Z' },
  { id: 12, ticketId: 5, authorId: 1, body: 'Нашли неисправный порт на коммутаторе, заказали замену. Пока переключили этаж на резервный канал.', createdAt: '2026-09-26T10:00:00Z' },
  { id: 13, ticketId: 6, authorId: 1, body: 'Учётная запись блокируется после нескольких попыток входа со старым паролем. Скажите, пожалуйста, на телефоне у вас настроена рабочая почта?', createdAt: '2026-09-26T09:15:00Z' },
  { id: 14, ticketId: 7, authorId: 1, body: 'Ошибка связана с правами доступа. Пришлите, пожалуйста, скриншот окна с ошибкой.', createdAt: '2026-09-28T12:00:00Z' },
  { id: 15, ticketId: 7, authorId: 3, body: 'Скриншот отправил вам на почту.', createdAt: '2026-09-28T12:25:00Z' },
  { id: 16, ticketId: 7, authorId: 1, body: 'Получил, спасибо. Передали проблему разработчикам CRM.', createdAt: '2026-09-29T08:40:00Z' },
  { id: 17, ticketId: 8, authorId: 1, body: 'Заявку приняли, клавиатура будет на складе к пятнице.', createdAt: '2026-10-01T07:30:00Z' },
  { id: 18, ticketId: 9, authorId: 1, body: 'Видим проблему, на сервере вышел из строя диск. Уже работаем, ориентировочно 2 часа.', createdAt: '2026-10-01T06:35:00Z' },
  { id: 19, ticketId: 9, authorId: 4, body: 'Подскажите, данные за вчера не пропадут?', createdAt: '2026-10-01T06:45:00Z' },
  { id: 20, ticketId: 9, authorId: 1, body: 'Нет, диски в массиве дублируются, данные в сохранности.', createdAt: '2026-10-01T06:50:00Z' },
  { id: 21, ticketId: 10, authorId: 1, body: 'Для настройки VPN понадобится доступ к вашему компьютеру. Какая операционная система установлена дома: Windows или macOS?', createdAt: '2026-10-03T08:10:00Z' },
  { id: 22, ticketId: 11, authorId: 1, body: 'Приняли, проверим настройки почтового сервера.', createdAt: '2026-10-03T10:00:00Z' },
  { id: 23, ticketId: 12, authorId: 1, body: 'В переговорной был отключён кабель HDMI от коммутационной панели. Подключил, проверил с двумя ноутбуками — изображение есть.', createdAt: '2026-10-05T09:30:00Z' },
  { id: 24, ticketId: 13, authorId: 1, body: 'Уточните, пожалуйста, кто ваш руководитель в отделе продаж — нужно его подтверждение.', createdAt: '2026-10-06T09:00:00Z' },
  { id: 25, ticketId: 13, authorId: 4, body: 'Руководитель — Кузнецов А. В., он уже написал вам письмо.', createdAt: '2026-10-06T09:40:00Z' },
  { id: 26, ticketId: 13, authorId: 1, body: 'Подтверждение получено, доступ выдан. Перезайдите в систему.', createdAt: '2026-10-07T09:50:00Z' },
]
