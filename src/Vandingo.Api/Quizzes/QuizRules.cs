using System.Globalization;
using System.Text;
using Vandingo.Api.Validation;

namespace Vandingo.Api.Quizzes;

/// <summary>What a Quiz must satisfy before it is saved: the Quiz as a whole, and each Question by its type's rules.</summary>
internal static class QuizRules
{
    public const int MinQuestions = 5;
    public const int MinDifficulty = 1;
    public const int MaxDifficulty = 20;

    /// <summary>How many letter tiles fit on a phone screen (three rows), and how many of them are random extras.</summary>
    private const int MaxSpellingTiles = 24;
    private const int ExtraSpellingTiles = 2;
    public const int MaxSpellingLetters = MaxSpellingTiles - ExtraSpellingTiles;

    /// <summary>Every question type, each with the check of the fields it uses.</summary>
    private static readonly Dictionary<string, Func<Question, (string Field, string Message)?>> TypeRules = new()
    {
        ["true-false"] = question => question.Answer is ["true"] or ["false"]
            ? null
            : ("answer", "A válasz Igaz vagy Hamis lehet."),
        ["word-matching"] = OneMeaning,
        // CheckQuestion has already made sure the text isn't empty.
        ["spelling"] = question => SpellableWord(question.Text!) ?? OneMeaning(question),
        ["multiple-choice"] = ChoicesAndAnswers,
        ["ordered"] = ItemsInOrder,
    };

    /// <summary>Everything wrong with the draft to be saved at this Difficulty; empty if it can be saved.</summary>
    public static IReadOnlyList<ValidationError> Check(int difficulty, QuizDraft draft)
    {
        var errors = new List<ValidationError>();
        if (difficulty is < MinDifficulty or > MaxDifficulty)
            errors.Add(new(null, "difficulty", $"A szint {MinDifficulty} és {MaxDifficulty} közötti egész szám lehet."));
        if (string.IsNullOrWhiteSpace(draft.Name))
            errors.Add(new(null, "name", "A kvíz neve nem lehet üres."));
        if (draft.DefaultTime is not > 0)
            errors.Add(new(null, "default_time", "Az alapidő kötelező, és legalább 1 másodperc."));

        var questions = draft.Questions ?? [];
        if (questions.Count < MinQuestions)
            errors.Add(new(null, "questions", $"Egy kvízben legalább {MinQuestions} kérdés kell, most {questions.Count} van."));
        for (var row = 0; row < questions.Count; row++)
        {
            if (CheckQuestion(questions[row]) is var (field, message)) errors.Add(new(row, field, message));
        }
        return errors;
    }

    /// <summary>The first thing wrong with the Question, if any.</summary>
    private static (string Field, string Message)? CheckQuestion(Question? question)
    {
        // The draft comes straight from the request, so any field may be missing despite its type.
        if (question?.Type is null || !TypeRules.TryGetValue(question.Type, out var typeRule))
            return ("type", "Ismeretlen kérdéstípus.");
        if (string.IsNullOrWhiteSpace(question.Text)) return ("text", "A kérdés szövege nem lehet üres.");
        if (question.Time is <= 0) return ("time", "Az idő legalább 1 másodperc.");
        return typeRule(question);
    }

    /// <summary>The characters a spelling word is built from, besides a–z: the digits and the accented Hungarian letters.</summary>
    private const string SpelledBesidesAsciiLetters = "0123456789áéíóöőúüű";

    /// <summary>
    /// A spelling word is built from one tile per letter of the Hungarian alphabet (which holds a–z) and per digit,
    /// plus the extra tiles; every other character is given, but any other letter would have no tile. Composed first,
    /// so an accent typed as a separate combining mark counts as the accented letter it makes.
    /// </summary>
    private static (string Field, string Message)? SpellableWord(string text)
    {
        var composed = text.Normalize(NormalizationForm.FormC);
        foreach (var rune in composed.EnumerateRunes())
        {
            var foreign = Rune.IsLetter(rune) && !IsSpelled(rune)
                || Rune.GetUnicodeCategory(rune) == UnicodeCategory.NonSpacingMark;
            if (foreign) return ("text", $"Csak a magyar ábécé betűi és számjegyek lehetnek benne, a(z) „{rune}” nem.");
        }
        var spelled = composed.EnumerateRunes().Count(IsSpelled);
        if (spelled == 0) return ("text", "Legalább egy betű vagy számjegy kell.");
        if (spelled > MaxSpellingLetters)
            return ("text", $"Legfeljebb {MaxSpellingLetters} betű és számjegy lehet, most {spelled} van.");
        return null;
    }

    /// <summary>A character that gets a tile: a–z, an accented Hungarian letter or a digit, in either case.</summary>
    private static bool IsSpelled(Rune rune)
    {
        var lower = Rune.ToLowerInvariant(rune);
        return lower.IsAscii && char.IsAsciiLetterLower((char)lower.Value)
            || lower.IsBmp && SpelledBesidesAsciiLetters.Contains((char)lower.Value);
    }

    private static (string Field, string Message)? OneMeaning(Question question) =>
        question.Answer is [var meaning] && !string.IsNullOrWhiteSpace(meaning)
            ? null
            : ("answer", "Pontosan egy magyar jelentés kell.");

    private static (string Field, string Message)? ChoicesAndAnswers(Question question)
    {
        var options = question.Options ?? [];
        if (TooFewOptions(options) is { } optionsError) return optionsError;
        var answer = question.Answer ?? [];
        if (answer.Count == 0) return ("answer", "Legalább egy helyes válasz kell.");
        return UnknownAnswer(answer, options);
    }

    /// <summary>
    /// An ordered Question offers at least 2 distinct items, distractors allowed, and its answer is at least 2
    /// distinct of them in their right order: a single item has nothing to order, a repeated one makes the
    /// right place ambiguous.
    /// </summary>
    private static (string Field, string Message)? ItemsInOrder(Question question)
    {
        var options = question.Options ?? [];
        if (TooFewOptions(options) is { } optionsError) return optionsError;
        if (FirstRepeated(options) is { } repeatedOption)
            return ("options", $"A(z) „{repeatedOption}” kétszer szerepel a válaszlehetőségek között.");
        var answer = question.Answer ?? [];
        if (answer.Count < 2) return ("answer", "Legalább 2 helyes válasz kell, hogy legyen mit sorba rakni.");
        if (FirstRepeated(answer) is { } repeatedAnswer)
            return ("answer", $"A(z) „{repeatedAnswer}” kétszer szerepel a helyes válaszok között.");
        return UnknownAnswer(answer, options);
    }

    /// <summary>An option-based Question needs at least 2 options, none of them empty.</summary>
    private static (string Field, string Message)? TooFewOptions(IReadOnlyList<string> options) =>
        options.Count < 2 || options.Any(string.IsNullOrWhiteSpace)
            ? ("options", "Legalább 2 nem üres válaszlehetőség kell.")
            : null;

    /// <summary>Every answer must be one of the options.</summary>
    private static (string Field, string Message)? UnknownAnswer(IReadOnlyList<string> answer, IReadOnlyList<string> options) =>
        answer.FirstOrDefault(item => !options.Contains(item)) is { } unknown
            ? ("answer", $"A(z) „{unknown}” nincs a válaszlehetőségek között.")
            : null;

    private static string? FirstRepeated(IEnumerable<string> items)
    {
        var seen = new HashSet<string>();
        return items.FirstOrDefault(item => !seen.Add(item));
    }
}
