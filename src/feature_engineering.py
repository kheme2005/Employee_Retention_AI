
import pandas as pd
import numpy as np
import os

# Load cleaned dataset
df = pd.read_csv("data/processed/cleaned_data.csv")

print("Original dataset shape:", df.shape)

# 1. Previous experience
df["PreviousExperienceYears"] = (
    df["TotalWorkingYears"] - df["YearsAtCompany"]
)

# 2. Company tenure ratio
df["CompanyTenureRatio"] = np.divide(
    df["YearsAtCompany"],
    df["TotalWorkingYears"],
    out=np.zeros(len(df), dtype=float),
    where=df["TotalWorkingYears"].to_numpy() != 0
)

# 3. Current role tenure ratio
df["RoleTenureRatio"] = np.divide(
    df["YearsInCurrentRole"],
    df["YearsAtCompany"],
    out=np.zeros(len(df), dtype=float),
    where=df["YearsAtCompany"].to_numpy() != 0
)

# 4. Companies per working year
df["CompaniesPerWorkingYear"] = np.divide(
    df["NumCompaniesWorked"],
    df["TotalWorkingYears"],
    out=np.zeros(len(df), dtype=float),
    where=df["TotalWorkingYears"].to_numpy() != 0
)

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
