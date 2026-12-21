
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import os

# Load cleaned dataset
df = pd.read_csv("data/processed/cleaned_data.csv")

# Create folder for graphs
os.makedirs("reports/eda", exist_ok=True)

sns.set_theme(style="whitegrid")

# 1. Attrition count
plt.figure(figsize=(7, 5))
sns.countplot(data=df, x="Attrition")
plt.title("Employee Attrition Distribution")
plt.xlabel("Attrition")
plt.ylabel("Number of Employees")
plt.savefig("reports/eda/attrition_distribution.png")
plt.show()

# 2. Attrition by overtime
overtime_data = pd.crosstab(
    df["OverTime"],
    df["Attrition"],
    normalize="index"
) * 100

print("\nAttrition by Overtime (%):")
print(overtime_data)

overtime_data.plot(
    kind="bar",
    figsize=(8, 5)
)
plt.title("Attrition by Overtime")
plt.xlabel("Overtime")
plt.ylabel("Percentage of Employees")
plt.xticks(rotation=0)
plt.tight_layout()
plt.savefig("reports/eda/attrition_overtime.png")
plt.show()

# 3. Attrition by department
department_data = pd.crosstab(
    df["Department"],
    df["Attrition"],
    normalize="index"
) * 100

print("\nAttrition by Department (%):")
print(department_data)

department_data.plot(
    kind="bar",
    figsize=(9, 5)
)
plt.title("Attrition by Department")
plt.xlabel("Department")
plt.ylabel("Percentage of Employees")
plt.xticks(rotation=0)
plt.tight_layout()
plt.savefig("reports/eda/attrition_department.png")
plt.show()

# 4. Job satisfaction vs attrition
satisfaction_data = (
    df.groupby("JobSatisfaction")["Attrition"]
    .apply(lambda x: (x == "Yes").mean() * 100)
)

print("\nAttrition by Job Satisfaction (%):")
print(satisfaction_data)

satisfaction_data.plot(
    kind="bar",
    figsize=(8, 5)
)
plt.title("Attrition by Job Satisfaction")
plt.xlabel("Job Satisfaction Score")
plt.ylabel("Attrition Percentage")
plt.xticks(rotation=0)
plt.tight_layout()
plt.savefig("reports/eda/job_satisfaction.png")
plt.show()

# 5. Work-life balance vs attrition
balance_data = (
    df.groupby("WorkLifeBalance")["Attrition"]
    .apply(lambda x: (x == "Yes").mean() * 100)
)

print("\nAttrition by Work-Life Balance (%):")
print(balance_data)

balance_data.plot(
    kind="bar",
    figsize=(8, 5)
)
plt.title("Attrition by Work-Life Balance")
plt.xlabel("Work-Life Balance Score")
plt.ylabel("Attrition Percentage")
plt.xticks(rotation=0)
plt.tight_layout()
plt.savefig("reports/eda/work_life_balance.png")
plt.show()

print("\nEDA completed successfully!")
print("Graphs saved inside reports/eda/")
