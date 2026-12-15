using ExamSphere.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ExamSphere.Api.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        if (await db.Users.AnyAsync())
            return;

        var admin = new User
        {
            FullName = "System Administrator",
            Email = "admin@examsphere.local",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Admin@123"),
            Role = UserRoles.Admin
        };

        var examiner = new User
        {
            FullName = "Dr. Ananya Sharma",
            Email = "examiner@examsphere.local",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Examiner@123"),
            Role = UserRoles.Examiner
        };

        var student1 = new User
        {
            FullName = "Aarav Verma",
            Email = "student@examsphere.local",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Student@123"),
            Role = UserRoles.Student
        };

        var student2 = new User
        {
            FullName = "Priya Nair",
            Email = "priya@examsphere.local",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Student@123"),
            Role = UserRoles.Student
        };

        db.Users.AddRange(admin, examiner, student1, student2);
        await db.SaveChangesAsync();

        var subject = new Subject
        {
            Name = "Computer Science Fundamentals",
            Code = "CS101",
            Description = "Core data structures, algorithms, and operating systems concepts.",
            CreatedById = examiner.Id
        };
        db.Subjects.Add(subject);
        await db.SaveChangesAsync();

        var questions = new List<Question>
        {
            new()
            {
                SubjectId = subject.Id,
                Text = "What is the time complexity of binary search on a sorted array of n elements?",
                OptionA = "O(n)",
                OptionB = "O(log n)",
                OptionC = "O(n log n)",
                OptionD = "O(1)",
                CorrectOption = "B",
                Marks = 2,
                Difficulty = "Easy",
                CreatedById = examiner.Id
            },
            new()
            {
                SubjectId = subject.Id,
                Text = "Which data structure uses FIFO (First In, First Out) ordering?",
                OptionA = "Stack",
                OptionB = "Queue",
                OptionC = "Binary Tree",
                OptionD = "Hash Table",
                CorrectOption = "B",
                Marks = 2,
                Difficulty = "Easy",
                CreatedById = examiner.Id
            },
            new()
            {
                SubjectId = subject.Id,
                Text = "In HTTP, which status code indicates that a resource was successfully created?",
                OptionA = "200 OK",
                OptionB = "201 Created",
                OptionC = "204 No Content",
                OptionD = "400 Bad Request",
                CorrectOption = "B",
                Marks = 2,
                Difficulty = "Medium",
                CreatedById = examiner.Id
            },
            new()
            {
                SubjectId = subject.Id,
                Text = "Which SQL clause is used to filter grouped rows after aggregation?",
                OptionA = "WHERE",
                OptionB = "ORDER BY",
                OptionC = "HAVING",
                OptionD = "DISTINCT",
                CorrectOption = "C",
                Marks = 2,
                Difficulty = "Medium",
                CreatedById = examiner.Id
            },
            new()
            {
                SubjectId = subject.Id,
                Text = "What does ACID stand for in database transactions?",
                OptionA = "Atomicity, Consistency, Isolation, Durability",
                OptionB = "Availability, Consistency, Integrity, Durability",
                OptionC = "Atomicity, Concurrency, Isolation, Distribution",
                OptionD = "Accuracy, Consistency, Isolation, Dependability",
                CorrectOption = "A",
                Marks = 2,
                Difficulty = "Easy",
                CreatedById = examiner.Id
            }
        };

        db.Questions.AddRange(questions);
        await db.SaveChangesAsync();

        var exam = new Exam
        {
            Title = "CS101 Mid-Term Assessment",
            Description = "Covers algorithms, data structures, HTTP, and database fundamentals.",
            SubjectId = subject.Id,
            DurationMinutes = 30,
            StartTimeUtc = DateTime.UtcNow.AddMinutes(-15),
            EndTimeUtc = DateTime.UtcNow.AddDays(7),
            TotalMarks = questions.Sum(q => q.Marks),
            PassingMarks = 4,
            IsPublished = true,
            ResultsPublished = false,
            CreatedById = examiner.Id
        };
        db.Exams.Add(exam);
        await db.SaveChangesAsync();

        for (int i = 0; i < questions.Count; i++)
        {
            db.ExamQuestions.Add(new ExamQuestion
            {
                ExamId = exam.Id,
                QuestionId = questions[i].Id,
                OrderIndex = i + 1
            });
        }

        db.ExamAssignments.AddRange(
            new ExamAssignment { ExamId = exam.Id, StudentId = student1.Id },
            new ExamAssignment { ExamId = exam.Id, StudentId = student2.Id }
        );
        await db.SaveChangesAsync();
    }
}
