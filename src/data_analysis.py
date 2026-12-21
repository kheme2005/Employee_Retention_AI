
import pandas as pd
import os

# Dataset location
file_path = "data/raw/employee_data.csv"

# Check whether dataset exists
if not os.path.exists(file_path):
    print("Dataset not found!")
    print("Please place employee_data.csv inside data/raw/")
    exit()

# Read dataset
df = pd.read_csv(file_path)

# Display basic information
print("\n========== DATASET OVERVIEW ==========")

print("\nFirst 5 Employees:")
print(df.head())

print("\nDataset Shape:")
print(df.shape)

print("\nColumn Names:")
print(df.columns.tolist())

print("\nDataset Information:")
df.info()

print("\nMissing Values:")
print(df.isnull().sum())

print("\nAttrition Distribution:")
print(df["Attrition"].value_counts())

print("\nAttrition Percentage:")
print(df["Attrition"].value_counts(normalize=True) * 100)
