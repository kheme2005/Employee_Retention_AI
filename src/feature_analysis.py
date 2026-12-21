
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import os

# Load feature-engineered dataset
df = pd.read_csv(
    "data/processed/feature_engineered_data.csv"
)

# Convert target into numeric values
df["AttritionNumeric"] = df["Attrition"].map({
    "Yes": 1,
    "No": 0
})

# Select numeric columns
numeric_df = df.select_dtypes(include="number")

# Calculate correlation with attrition
correlation = numeric_df.corr()["AttritionNumeric"]

# Sort correlations
correlation = correlation.drop("AttritionNumeric")
correlation = correlation.sort_values(
    key=abs,
    ascending=False
)

print("\nFeatures most correlated with Attrition:")
print(correlation.head(15))

# Save correlation results
correlation.to_csv(
    "reports/attrition_correlation.csv"
)

# Plot top 15 correlations
top_features = correlation.head(15)

plt.figure(figsize=(10, 7))

sns.barplot(
    x=top_features.values,
    y=top_features.index
)

plt.title("Top 15 Features Correlated with Attrition")
plt.xlabel("Correlation")
plt.ylabel("Features")

plt.tight_layout()

os.makedirs("reports/eda", exist_ok=True)

plt.savefig(
    "reports/eda/feature_correlation.png"
)

plt.show()

print("\nFeature analysis completed!")
