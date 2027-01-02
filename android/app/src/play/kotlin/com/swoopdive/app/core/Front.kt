package com.swoopdive.app.core

/** What is in front, in the version for Google Play: a page in its own browser, named by its host. It sees no other app. */
class Front(private val ownPackage: String, private val ownName: String, private val answers: Boolean, private val managers: (String) -> Boolean) {
    fun zone(s: Screen): Zone = if (s.locked) Zone.Locked else if (s.pkg == ownPackage) Zone.Own else manager(s.pkg)?.let { Zone.Passwords(it) } ?: Zone.Free
    /** The password manager, or another site that is the person's alone, whose page this is; or null. */
    fun manager(pkg: String): String? = Sites.left(pkg.removePrefix("web:")) ?: if (managers(pkg)) "This password manager" else null
    fun ownSwitch(s: Screen, t: Thing) = false
    fun installs(pkg: String) = false
    /** What the person confirms right before it is done, in both modes: accepting terms or cookies, and making or changing an account or a password. null: it is none of these. [t] null: Enter. */
    fun confirms(s: Screen, t: Thing?, words: String): Verdict? {
        val w = words.trim(); if (t?.field == true || w.isEmpty()) return null
        val long = w.split(Regex("\\s+")).size; val tick = t?.kind == Kind.CHECK || t?.kind == Kind.SWITCH; val link = t?.kind == Kind.LINK || t?.kind == Kind.TEXT
        if (tick) return if (ACCEPT.containsMatchIn(w) || TERMS.containsMatchIn(w)) Verdict.Ask(Verdict.Why.AGREE, w) else null
        if (REFUSE.containsMatchIn(w)) return null
        if (long <= (if (link) 4 else 8) && ACCEPT.containsMatchIn(w)) return Verdict.Ask(Verdict.Why.AGREE, w)
        if (link) return null // it only leads to the page for it
        // The last step of a password change often only says "Save"; what shows it is a page with two fields for passwords, or one that is about the account.
        val last = long <= 3 && SAVE.containsMatchIn(w); val twice = s.things.count { it.kind == Kind.PASSWORD } > 1
        return if (long <= 7 && ACCOUNT.containsMatchIn(w) || twice && (last || t == null) || last && !GOES_ON.matches(w) && s.things.any { !it.control && ABOUT.matches(it.name.trim()) }) Verdict.Ask(Verdict.Why.CHANGE, w) else null
    }

    private companion object {
        val I = RegexOption.IGNORE_CASE
        val ACCEPT = Words.any("accept|agree|i consent|allow all(?: cookies)?", listOf("akzeptieren", "akzeptiere", "zustimmen", "stimme zu", "stimme allen zu", "einverstanden", "annehmen", "aceptar", "acepto", "estoy de acuerdo", "accepter", "accepte", "j'accepte", "d'accord", "accetta", "accetto", "accettare", "aceitar", "aceito", "concordo",
            "akceptuj", "akceptuję", "zgadzam się", "accepteren", "akkoord", "принять", "принимаю", "согласен", "согласна", "соглашаюсь", "прийняти", "погоджуюсь", "kabul et", "kabul ediyorum", "स्वीकार", "सहमत", "সম্মত", "গ্রহণ", "একমত", "أوافق", "موافق", "قبول", "同意", "接受", "承諾", "동의", "수락"))
        val REFUSE = Words.any("don't|do not|not|decline|reject|refuse|disagree|without|only necessary|necessary only", listOf("nicht", "ablehnen", "ohne", "no", "rechazar", "refuser", "sans", "rifiuta", "non", "não", "recusar", "nie", "odrzuć", "niet", "weigeren", "не", "отклонить", "reddet", "অসম্মত", "असहमत", "अस्वीकार", "لا", "رفض", "不同意", "拒绝", "拒絕", "同意しない", "拒否", "동의하지", "거부"))
        val TERMS = Words.any("terms(?: of (?:use|service))?|conditions|privacy (?:policy|notice|statement)|user agreement|licen[cs]e agreement", listOf("agb", "nutzungsbedingungen", "geschäftsbedingungen", "datenschutzerklärung", "términos", "condiciones", "política de privacidad", "conditions générales", "politique de confidentialité", "termini", "condizioni", "informativa sulla privacy", "termos", "condições",
            "regulamin", "voorwaarden", "privacyverklaring", "условия", "политика конфиденциальности", "умови", "şartlar", "koşullar", "नियम", "शर्तें", "শর্তাবলী", "শর্ত", "الشروط", "الأحكام", "条款", "條款", "隐私政策", "利用規約", "プライバシーポリシー", "약관"))
        private const val OF = "(?: (?:an?|my|your|the|this|new|free))*"
        val ACCOUNT = Words.any("(?:create|open|delete|close|remove|deactivate|disable|suspend)$OF (?:account|profile)|sign up|sign me up|register|(?:change|update|save|set|reset|create|confirm|verify|add|remove)$OF (?:password|passcode|pin|e-?mail(?: address)?|(?:phone|mobile)(?: number)?|user ?name|recovery \\w+)|(?:turn|switch) (?:on|off) (?:2|two)\\S*.*|(?:enable|disable) (?:2|two)\\S*.*|(?:cancel|end|change|upgrade|downgrade)$OF (?:subscription|membership|plan)|(?:sign|log) ?out (?:of )?(?:all|every\\w*).*",
            listOf("konto erstellen", "konto anlegen", "konto eröffnen", "konto löschen", "registrieren", "passwort ändern", "passwort speichern", "passwort zurücksetzen", "kennwort ändern", "e-mail-adresse ändern", "abo kündigen", "crear cuenta", "crear una cuenta", "registrarse", "registrarme", "eliminar cuenta", "cambiar contraseña", "cambiar la contraseña", "restablecer contraseña",
                "créer un compte", "créer mon compte", "s'inscrire", "supprimer le compte", "changer le mot de passe", "modifier le mot de passe", "criar conta", "criar uma conta", "cadastrar-se", "cadastre-se", "excluir conta", "alterar senha", "mudar senha", "crea account", "crea un account", "registrati", "elimina account", "cambia password", "modifica password",
                "utwórz konto", "załóż konto", "zarejestruj się", "usuń konto", "zmień hasło", "account aanmaken", "registreren", "account verwijderen", "wachtwoord wijzigen", "создать аккаунт", "зарегистрироваться", "удалить аккаунт", "изменить пароль", "сменить пароль", "створити акаунт", "зареєструватися", "змінити пароль", "hesap oluştur", "kayıt ol", "hesabı sil", "şifreyi değiştir",
                "खाता बनाएं", "खाता बनाएँ", "अकाउंट बनाएं", "पंजीकरण", "खाता हटाएं", "पासवर्ड बदलें", "অ্যাকাউন্ট তৈরি", "অ্যাকাউন্ট খুলুন", "নিবন্ধন", "অ্যাকাউন্ট মুছুন", "পাসওয়ার্ড পরিবর্তন", "পাসওয়ার্ড বদলান", "إنشاء حساب", "تسجيل حساب", "حذف الحساب", "تغيير كلمة المرور",
                "注册", "註冊", "创建账号", "创建帐户", "建立帳戶", "注销账号", "修改密码", "更改密码", "變更密碼", "アカウントを作成", "アカウント作成", "新規登録", "アカウントを削除", "パスワードを変更", "회원가입", "계정 만들기", "계정 삭제", "비밀번호 변경"))
        val GOES_ON = Words.any("continue|next|ok|done", listOf("weiter", "fertig", "continuer", "suivant", "continuar", "siguiente", "continua", "avanti", "dalej", "verder", "продолжить", "далее", "devam", "जारी रखें", "এগিয়ে যান", "متابعة", "继续", "下一步", "次へ", "続ける", "계속", "다음"))
        val SAVE = Words.any("save|update|apply|confirm|submit|change|create|reset|finish|continue|next|ok|done", listOf("speichern", "sichern", "ändern", "bestätigen", "übernehmen", "weiter", "fertig", "enregistrer", "confirmer", "valider", "continuer", "suivant", "guardar", "confirmar", "actualizar", "continuar", "siguiente", "salvar", "atualizar", "salva", "conferma", "aggiorna", "continua", "avanti",
            "zapisz", "potwierdź", "zmień", "dalej", "opslaan", "bevestigen", "wijzigen", "verder", "сохранить", "подтвердить", "продолжить", "далее", "зберегти", "підтвердити", "kaydet", "onayla", "devam", "सहेजें", "पुष्टि करें", "बदलें", "সংরক্ষণ", "নিশ্চিত করুন", "পরিবর্তন", "حفظ", "تأكيد", "متابعة", "保存", "确认", "確認", "提交", "继续", "変更", "次へ", "저장", "확인", "변경", "계속"))
        /** The headline of a page about the person's account. */
        val ABOUT = Regex("(?:(?:my|your|edit|manage) )?(?:account|profile)(?: (?:settings|details|information|security))?|(?:sign-?in|login|password)(?: (?:and|&))? (?:settings|security)|(?:change|reset|new) password|personal (?:information|details|info)|(?:mein |dein )?(?:konto|profil)(?:einstellungen|daten)?|kontoeinstellungen|persönliche daten|passwort ändern|(?:mon |votre )?compte|paramètres du compte|(?:mi |tu )?cuenta|configuración de la cuenta|(?:minha )?conta|configurações da conta|(?:il mio )?account|impostazioni account|(?:moje )?konto|ustawienia konta|учетная запись|настройки аккаунта|hesabım|hesap ayarları|खाता सेटिंग|অ্যাকাউন্ট সেটিংস|إعدادات الحساب|账号设置|帐户设置|アカウント設定|계정 설정", I)
    }
}
