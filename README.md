# FLASHBAK — Рабочая CRM-панель

Корпоративная система для координации сотрудников обзвона, передачи заявок администратору, учёта оплат в армянских драмах (֏) с расчётом комиссии (по умолчанию 20%), выгрузки отчётов в CSV / Excel и встроенного чата на базе Firebase.

## Быстрая публикация на GitHub Pages

1. Создайте новый репозиторий на GitHub и загрузите файлы проекта (включая скрытую папку `.github/workflows/deploy.yml`).
2. Откройте репозиторий на GitHub: **Settings → Pages**.
3. В разделе **Build and deployment → Source** выберите **GitHub Actions**.
4. Перейдите во вкладку **Actions** и дождитесь завершения сборки (~1 минута) — появится готовая ссылка вида `https://<ваш-логин>.github.io/<имя-репозитория>/`.

## Настройка Firebase (1 раз)

1. Откройте [Firebase Console](https://console.firebase.google.com/) и выберите проект `gen-lang-client-0484298519`.
2. **Вход по коду без Google-аккаунта**:
   - **Authentication → Sign-in method → Anonymous** → включите **Enable** и нажмите **Save**.
3. **Домен для GitHub Pages**:
   - **Authentication → Settings → Authorized domains → Add domain** → добавьте `<ваш-логин>.github.io`.

## Коды входа

- **Администратор**: `2278`
- **Сотрудники**: личные коды создаются администратором в разделе **Рабочие и процент**.

## Скрипты

- `npm run dev` — локальный запуск разработки на порту 3000
- `npm run lint` — проверка типов TypeScript
- `npm run build` — сборка production-версии в папку `dist/`
