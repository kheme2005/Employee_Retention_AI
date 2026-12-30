import os

import pandas as pd

if __package__:
    from .employee_features import add_employee_features
else:
    from employee_features import add_employee_features

# Load cleaned dataset
df = pd.read_csv("data/processed/cleaned_data.csv")

print("Original dataset shape:", df.shape)

add_employee_features(df)

# Display newly created features
new_features = [
    "PreviousExperienceYears",
    "CompanyTenureRatio",
    "RoleTenureRatio",
    "CompaniesPerWorkingYear"
]

print("\nNew Features:")
print(df[new_features].head(10))

# Check for impossible negative values
print("\nNegative Previous Experience Records:")
print((df["PreviousExperienceYears"] < 0).sum())

print("\nCompany Tenure Ratio Above 1:")
print((df["CompanyTenureRatio"] > 1).sum())

print("\nRole Tenure Ratio Above 1:")
print((df["RoleTenureRatio"] > 1).sum())

# Summary statistics
print("\nNew Feature Statistics:")
print(df[new_features].describe())

# Save feature-engineered dataset
os.makedirs("data/processed", exist_ok=True)

df.to_csv(
    "data/processed/feature_engineered_data.csv",
    index=False
)

print("\nFeature Engineering Completed!")
print("Final dataset shape:", df.shape)
print("Saved: data/processed/feature_engineered_data.csv")
