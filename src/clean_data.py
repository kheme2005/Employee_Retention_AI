
import pandas as pd

# Load original dataset
df = pd.read_csv("data/raw/employee_data.csv")

print("Original dataset shape:", df.shape)

# Check duplicate rows
duplicates = df.duplicated().sum()
print("\nDuplicate rows:", duplicates)

# Remove duplicate rows
df = df.drop_duplicates()

# Find columns containing only one unique value
constant_columns = [
    column for column in df.columns
    if df[column].nunique() <= 1
]

print("\nConstant columns:", constant_columns)

# Remove unnecessary constant columns
df = df.drop(columns=constant_columns)

# Check missing values again
print("\nMissing values:")
print(df.isnull().sum().sum())

# Save cleaned dataset
df.to_csv("data/processed/cleaned_data.csv", index=False)

print("\nCleaned dataset shape:", df.shape)
print("Cleaned dataset saved successfully!")
